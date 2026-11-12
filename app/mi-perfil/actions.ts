"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { TERMS_VERSION } from "@/lib/config";
import { seedUuid } from "@/lib/data/ids";
import { events } from "@/lib/data/seed";
import { normalizeChileanMobile } from "@/lib/domain/phone";
import { currentUser, userClient } from "@/lib/db/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

const ProfileSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre.").max(40, "Usa un nombre más corto (máximo 40 letras)."),
  phone: z.string().max(30),
  terms: z.literal("on", { message: "Para usar Revent tienes que aceptar los términos y la política de privacidad." }),
});

/** Saves name and phone, and records consent to the current terms (Ley 21.719: versioned, provable). */
export async function saveProfile(formData: FormData): Promise<ActionResult> {
  const user = await currentUser();
  const sb = await userClient();
  if (!user || !sb) return { ok: false, error: "Tu sesión expiró. Vuelve a entrar." };
  const parsed = ProfileSchema.safeParse({ name: formData.get("nombre"), phone: formData.get("telefono") ?? "", terms: formData.get("terminos") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const phone = normalizeChileanMobile(parsed.data.phone);
  if (!phone) return { ok: false, error: "Escribe tu celular chileno, por ejemplo +56 9 1234 5678." };

  // RLS + column grants: a user can change only their own name and phone.
  const { error } = await sb.from("profiles").update({ display_name: parsed.data.name, phone }).eq("user_id", user.id);
  if (error) return { ok: false, error: "No pudimos guardar tus datos. Intenta de nuevo." };
  const { count } = await sb.from("consents").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("kind", "terminos").eq("version", TERMS_VERSION);
  if (!count) {
    const { error: consentError } = await sb.from("consents").insert([
      { user_id: user.id, kind: "terminos", version: TERMS_VERSION },
      { user_id: user.id, kind: "privacidad", version: TERMS_VERSION },
    ]);
    if (consentError) return { ok: false, error: "No pudimos registrar tu aceptación. Intenta de nuevo." };
  }
  return { ok: true };
}

export interface MyListing {
  id: string;
  eventSlug: string;
  eventName: string;
  ticketType: string;
  price: number;
  status: "publicada" | "reservada" | "revision" | "rechazada" | "retirada" | "vendida";
  reasons: string[];
  createdAt: string;
}

const byEventId = new Map(events.map((e) => [seedUuid(e.id), e]));
const byTypeId = new Map(events.flatMap((e) => e.ticketTypes.map((t) => [seedUuid(t.id), t] as const)));

/** The signed-in seller's listings with their verification outcome. */
export async function myListings(): Promise<MyListing[]> {
  const user = await currentUser();
  const sb = await userClient();
  if (!user || !sb) return [];
  const { data } = await sb
    .from("listings")
    .select("id, event_id, ticket_type_id, price, status, created_at, verifications(reasons, review_decision, review_note, created_at)")
    .eq("seller_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  return (data ?? []).flatMap((l) => {
    const ev = byEventId.get(l.event_id);
    const tt = byTypeId.get(l.ticket_type_id);
    if (!ev || !tt) return [];
    const ver = (l.verifications as { reasons: string[]; review_note: string | null }[] | null)?.[0];
    const status: MyListing["status"] =
      l.status === "publicada" ? "publicada" : l.status === "reservada" ? "reservada" : l.status === "revision_manual" || l.status === "verificando" ? "revision" : l.status === "vendida" || l.status === "reemitida" || l.status === "pagada" ? "vendida" : l.status === "retirada" ? "retirada" : "rechazada";
    const reasons = [...(ver?.reasons ?? []), ...(ver?.review_note ? [ver.review_note] : [])];
    return [{ id: l.id, eventSlug: ev.slug, eventName: ev.name, ticketType: tt.name, price: l.price, status, reasons, createdAt: l.created_at }];
  });
}

/** Withdraws one of the seller's open listings (only through the SQL function: status only, open states only). */
export async function withdrawListing(id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Publicación no válida." };
  const sb = await userClient();
  if (!sb) return { ok: false, error: "Tu sesión expiró. Vuelve a entrar." };
  const { error } = await sb.rpc("withdraw_listing", { listing: id });
  if (error) return { ok: false, error: "Esta publicación ya no se puede retirar." };
  updateTag("listings");
  return { ok: true };
}
