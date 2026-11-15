"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { updateTag } from "next/cache";
import { z } from "zod";
import { isSupabaseConfigured, TERMS_VERSION } from "@/lib/config";
import { seedUuid } from "@/lib/data/ids";
import { dbEventSettings } from "@/lib/data/db-catalog";
import { events } from "@/lib/data/seed";
import { looksLikeRelisting } from "@/lib/domain/fingerprint";
import { effectiveCap, formatCLP } from "@/lib/domain/pricing";
import { decisionHeadline, type DeclaredTicket } from "@/lib/domain/verification";
import { adminClient, currentUser } from "@/lib/db/server";
import { allow } from "@/lib/rate-limit";
import { runVerification, type DuplicateLookup } from "@/lib/verification/pipeline";
import type { OwnFingerprint, PublishResult } from "@/lib/verification/types";

/* The browser re-encodes the ticket as a ≤1600 px JPEG (~300 KB); the PDF original is optional.
   Both together stay under Vercel's 4.5 MB request limit. */
const MAX_IMAGE_BYTES = 1_500_000;
const MAX_ORIGINAL_BYTES = 2_500_000;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ORIGINAL_TYPES = ["application/pdf", ...IMAGE_TYPES];

const clp = z.coerce.number().int().positive().max(5_000_000);
const FormSchema = z.object({
  eventSlug: z.string().regex(/^[a-z0-9-]{1,120}$/),
  ticketTypeId: z.string().regex(/^[a-z0-9-]{1,60}$/),
  paidPrice: clp,
  price: clp,
  own: z.string().max(20_000).optional(),
});

const OwnSchema = z.array(z.object({ codeFingerprint: z.string().regex(/^[0-9a-f]{64}$/).nullable(), phash: z.string().regex(/^[0-9a-f]{16}$/) })).max(200);

/** Demo duplicate index: codes and image hashes published through this server instance. */
const demoIndex: { code: string | null; phash: string; owner: string }[] = [];

function fail(error: string, field?: Extract<PublishResult, { ok: false }>["field"]): PublishResult {
  return { ok: false, error, field };
}

async function clientKey(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

/**
 * Verifies an uploaded ticket and, if it passes, publishes it. Runs the same checks in the
 * demo and with Supabase; only where results are stored changes.
 */
export async function verifyAndPublish(formData: FormData): Promise<PublishResult> {
  const parsed = FormSchema.safeParse({
    eventSlug: formData.get("eventSlug"),
    ticketTypeId: formData.get("ticketTypeId"),
    paidPrice: formData.get("paidPrice"),
    price: formData.get("price"),
    own: formData.get("own") ?? undefined,
  });
  if (!parsed.success) return fail("Revisa los datos del formulario.");
  const form = parsed.data;

  const base = events.find((e) => e.slug === form.eventSlug);
  const type = base?.ticketTypes.find((t) => t.id === form.ticketTypeId);
  if (!base || !type) return fail("Elige un evento y un tipo de entrada de la lista.", "evento");
  // The organizer's own cap and on/off switch (their panel) win over the catalog's defaults.
  const event = { ...base, ...(await dbEventSettings())[base.id] };
  if (!event.resaleEnabled) return fail("La productora de este evento no permite la reventa.", "evento");
  if (Date.parse(event.startsAt) < Date.now()) return fail("Este evento ya pasó.", "evento");

  const cap = effectiveCap(form.paidPrice, event.capPct, type.officialPrice, event.regulated === "ley_19327");
  if (form.price > cap) return fail(`El máximo para esta entrada es ${formatCLP(cap)}.`, "precio");

  const image = formData.get("image");
  if (!(image instanceof File) || image.size === 0) return fail("Adjunta tu entrada.", "archivo");
  if (!IMAGE_TYPES.includes(image.type) || image.size > MAX_IMAGE_BYTES) return fail("No pudimos leer el archivo. Prueba con una captura en PNG o JPG.", "archivo");
  const original = formData.get("original");
  if (original !== null && (!(original instanceof File) || !ORIGINAL_TYPES.includes(original.type) || original.size > MAX_ORIGINAL_BYTES)) {
    return fail("El archivo es muy grande o no es PDF ni imagen (máximo 2,5 MB).", "archivo");
  }

  const declared: DeclaredTicket = {
    eventName: event.name,
    eventAliases: event.headliner ? [event.headliner] : [],
    eventStartsAt: event.startsAt,
    ticketTypeName: type.name,
    paidPrice: form.paidPrice,
    officialPrice: type.officialPrice,
  };
  const buffer = Buffer.from(await image.arrayBuffer());

  if (!isSupabaseConfigured()) return demoPublish(buffer, declared, form, event.slug);

  // Real mode ---------------------------------------------------------------------------------
  if (!event.real) return fail("Por ahora solo se publican entradas de eventos reales, como la Gala Comercial UC.", "evento");
  if (event.directDeal && formData.get("contacto") !== "on") return fail("Para vender en la Gala tienes que aceptar compartir tu celular con quien reserve.", "cuenta");
  const user = await currentUser();
  if (!user) return fail("Inicia sesión para publicar.", "cuenta");
  const admin = adminClient();
  if (!admin) return fail("La publicación no está disponible en este momento. Intenta más tarde.");

  const { data: profile } = await admin.from("profiles").select("display_name, phone, phone_verified, email_verified").eq("user_id", user.id).single();
  if (!profile?.phone) return fail("Agrega tu celular en Mi perfil antes de publicar.", "cuenta");
  if (process.env.NEXT_PUBLIC_SMS_ENABLED === "true" && !profile.phone_verified) return fail("Verifica tu celular con el código SMS antes de publicar.", "cuenta");
  const { count: consent } = await admin.from("consents").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("kind", "terminos").eq("version", TERMS_VERSION);
  if (!consent) return fail("Acepta los términos en Mi perfil antes de publicar.", "cuenta");
  if (event.directDeal) {
    // Ley 21.719: the seller's explicit, versioned consent to share their phone with the buyer.
    const { error: consentError } = await admin.from("consents").insert({ user_id: user.id, kind: "contacto_trato_directo", version: TERMS_VERSION });
    if (consentError) return fail("No pudimos registrar tu autorización. Intenta de nuevo.");
  }

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count: recent } = await admin.from("tickets").select("id", { count: "exact", head: true }).eq("owner_id", user.id).gte("created_at", since);
  if ((recent ?? 0) >= 10) return fail("Publicaste muchas entradas en la última hora. Espera un rato y vuelve a intentar.");

  const eventId = seedUuid(event.id);
  const lookup: DuplicateLookup = async (code, phash) => {
    let codeListedByOther = false;
    let codeListedBySelf = false;
    if (code) {
      const { data } = await admin.from("tickets").select("owner_id").eq("code_fingerprint", code).eq("status", "activa").limit(5);
      for (const row of data ?? []) {
        if (row.owner_id === user.id) codeListedBySelf = true;
        else codeListedByOther = true;
      }
    }
    const { data: same } = await admin.from("tickets").select("phash, code_fingerprint").eq("event_id", eventId).eq("status", "activa").limit(1000);
    const nearImage = looksLikeRelisting({ codeFingerprint: code, phash }, (same ?? []).map((t) => ({ codeFingerprint: t.code_fingerprint, phash: t.phash })));
    return { codeListedByOther, codeListedBySelf, nearImage };
  };

  const run = await runVerification(buffer, declared, lookup);
  const { result, signals } = run;

  // Store the file privately: a PDF as uploaded; an image only as our clean re-encode (no EXIF/GPS).
  const ticketId = randomUUID();
  const isPdf = original instanceof File && original.type === "application/pdf";
  const imagePath = `${user.id}/${ticketId}.jpg`;
  const filePath = isPdf ? `${user.id}/${ticketId}.pdf` : imagePath;
  const uploads = [admin.storage.from("entradas").upload(imagePath, signals.clean, { contentType: "image/jpeg", upsert: false })];
  if (isPdf) uploads.push(admin.storage.from("entradas").upload(filePath, Buffer.from(await original.arrayBuffer()), { contentType: "application/pdf", upsert: false }));
  const uploaded = await Promise.all(uploads);
  const cleanup = () => admin.storage.from("entradas").remove(isPdf ? [imagePath, filePath] : [imagePath]);
  if (uploaded.some((u) => u.error)) {
    await cleanup();
    return fail("No pudimos guardar tu archivo. Intenta de nuevo.");
  }

  const ticketStatus = result.decision === "rechazada" ? "rechazada" : "activa";
  const { error: ticketError } = await admin.from("tickets").insert({
    id: ticketId,
    owner_id: user.id,
    event_id: eventId,
    ticket_type_id: seedUuid(type.id),
    file_path: filePath,
    file_mime: isPdf ? "application/pdf" : "image/jpeg",
    image_path: isPdf ? imagePath : null,
    code_fingerprint: signals.codeFingerprint,
    phash: signals.phash,
    status: ticketStatus,
  });
  if (ticketError) {
    await cleanup();
    // 23505 = the unique index caught a duplicate that raced past the lookup.
    if (ticketError.code === "23505") return fail("Esta entrada ya está publicada: el mismo código no se puede vender dos veces.", "archivo");
    return fail("No pudimos registrar tu entrada. Intenta de nuevo.");
  }

  const listingStatus = result.decision === "aprobada" ? "publicada" : result.decision === "revision" ? "revision_manual" : "rechazada";
  const { data: listing, error: listingError } = await admin
    .from("listings")
    .insert({
      event_id: eventId,
      ticket_type_id: seedUuid(type.id),
      seller_id: user.id,
      ticket_id: ticketId,
      price: form.price,
      paid_price: form.paidPrice,
      status: listingStatus,
      published_at: listingStatus === "publicada" ? new Date().toISOString() : null,
    })
    .select("id")
    .single();
  if (listingError || !listing) {
    await admin.from("tickets").delete().eq("id", ticketId);
    await cleanup();
    return fail(listingError?.code === "23514" ? `El máximo para esta entrada es ${formatCLP(cap)}.` : "No pudimos crear la publicación. Intenta de nuevo.");
  }

  await admin.from("verifications").insert({
    ticket_id: ticketId,
    listing_id: listing.id,
    decision: result.decision,
    risk_score: result.riskScore,
    reasons: result.reasons,
    steps: result.steps,
    reading: run.reading,
    ai_mode: run.aiMode,
    duration_ms: run.durationMs,
  });
  if (listingStatus === "publicada") updateTag("listings");

  return {
    ok: true,
    mode: "real",
    decision: result.decision,
    headline: decisionHeadline(result.decision),
    reasons: result.reasons,
    steps: result.steps,
    eventSlug: event.slug,
    eventName: event.name,
    ticketType: type.name,
    price: form.price,
    listingId: listing.id,
    codeFingerprint: null,
    phash: signals.phash,
    durationMs: run.durationMs,
  };
}

async function demoPublish(buffer: Buffer, declared: DeclaredTicket, form: z.infer<typeof FormSchema>, eventSlug: string): Promise<PublishResult> {
  const key = await clientKey();
  if (!allow(`publish:${key}`, 20, 60 * 60 * 1000)) return fail("Publicaste muchas entradas en la última hora. Espera un rato y vuelve a intentar.");

  let own: OwnFingerprint[] = [];
  try {
    own = form.own ? OwnSchema.parse(JSON.parse(form.own)) : [];
  } catch {
    own = [];
  }
  const lookup: DuplicateLookup = async (code, phash) => {
    const codeListedBySelf = !!code && own.some((o) => o.codeFingerprint === code);
    const codeListedByOther = !!code && !codeListedBySelf && demoIndex.some((d) => d.code === code && d.owner !== key);
    const nearImage = looksLikeRelisting({ codeFingerprint: code, phash }, [...own, ...demoIndex.map((d) => ({ codeFingerprint: d.code, phash: d.phash }))]);
    return { codeListedByOther, codeListedBySelf, nearImage };
  };

  let run;
  try {
    run = await runVerification(buffer, declared, lookup);
  } catch {
    return fail("No pudimos leer el archivo. Prueba con otra captura o con el PDF original.", "archivo");
  }
  const { result, signals } = run;
  if (result.decision !== "rechazada") {
    demoIndex.push({ code: signals.codeFingerprint, phash: signals.phash, owner: key });
    if (demoIndex.length > 5000) demoIndex.splice(0, demoIndex.length - 5000);
  }
  return {
    ok: true,
    mode: "demo",
    decision: result.decision,
    headline: decisionHeadline(result.decision),
    reasons: result.reasons,
    steps: result.steps,
    eventSlug,
    eventName: declared.eventName,
    ticketType: declared.ticketTypeName,
    price: form.price,
    listingId: null,
    codeFingerprint: signals.codeFingerprint,
    phash: signals.phash,
    durationMs: run.durationMs,
  };
}
