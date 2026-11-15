"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { adminClient, currentUser, userClient } from "@/lib/db/server";
import { flushEmailOutbox } from "@/lib/notify-email";

export type AdminResult = { ok: true } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  solo_admin: "No tienes permiso de administración.",
  motivo_corto: "Escribe el motivo (al menos una frase): lo ven el comprador y el vendedor.",
  estado_invalido: "Este reclamo ya fue resuelto.",
  cuenta_no_existe: "No hay ninguna cuenta con ese correo. La persona tiene que entrar al sitio una vez primero.",
  rol_invalido: "Elige un rol de la lista.",
  no_encontrada: "No la encontramos.",
};
const explain = (m?: string) => (m && MESSAGES[m.trim()]) || "No pudimos completar la acción. Intenta de nuevo.";

/** Every admin action re-checks the role (never trusts the page) and runs as the admin user: the SQL function checks it again. */
async function adminDb() {
  const user = await currentUser();
  if (!user?.isAdmin) return null;
  return userClient();
}

const Resolve = z.object({ orderId: z.string().uuid(), action: z.enum(["reembolsar", "liberar"]), note: z.string().trim().min(10).max(1000) });

export async function resolveDispute(input: z.input<typeof Resolve>): Promise<AdminResult> {
  const parsed = Resolve.safeParse(input);
  if (!parsed.success) return { ok: false, error: MESSAGES.motivo_corto };
  const sb = await adminDb();
  if (!sb) return { ok: false, error: MESSAGES.solo_admin };
  const { error } = await sb.rpc("resolve_dispute", { p_order: parsed.data.orderId, p_action: parsed.data.action, p_note: parsed.data.note });
  if (error) return { ok: false, error: explain(error.message) };
  updateTag("listings");
  const admin = adminClient();
  after(() => flushEmailOutbox(admin));
  return { ok: true };
}

const Member = z.object({ organizerId: z.string().uuid(), email: z.string().trim().email().max(200), role: z.enum(["owner", "ops", "puerta"]).nullable() });

export async function setOrganizerMember(input: z.input<typeof Member>): Promise<AdminResult> {
  const parsed = Member.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Revisa el correo." };
  const sb = await adminDb();
  if (!sb) return { ok: false, error: MESSAGES.solo_admin };
  const { error } = await sb.rpc("admin_set_organizer_member", { p_org: parsed.data.organizerId, p_email: parsed.data.email, p_role: parsed.data.role });
  return error ? { ok: false, error: explain(error.message) } : { ok: true };
}
