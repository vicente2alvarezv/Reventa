"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { adminClient, currentUser } from "@/lib/db/server";

const ReviewSchema = z.object({
  verificationId: z.string().uuid(),
  decision: z.enum(["aprobada", "rechazada"]),
  note: z.string().trim().max(500).optional(),
});

export type ReviewResult = { ok: true } | { ok: false; error: string };

/**
 * A reviewer's decision on a ticket the pipeline sent to manual review. Re-checks the admin role
 * on every call (never trusts the page that rendered the button). The override is stored next to
 * the machine's decision so H4 can measure false positives and negatives.
 */
export async function reviewListing(input: z.input<typeof ReviewSchema>): Promise<ReviewResult> {
  const parsed = ReviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Datos no válidos." };
  const user = await currentUser();
  if (!user?.isAdmin) return { ok: false, error: "No tienes permiso para revisar." };
  const admin = adminClient();
  if (!admin) return { ok: false, error: "Falta configurar la clave de servicio." };
  const { verificationId, decision, note } = parsed.data;
  if (decision === "rechazada" && !note) return { ok: false, error: "Escribe el motivo del rechazo: el vendedor lo va a ver." };

  const { data: v } = await admin.from("verifications").select("id, ticket_id, listing_id, review_decision").eq("id", verificationId).single();
  if (!v || v.review_decision) return { ok: false, error: "Esta entrada ya fue revisada." };

  const now = new Date().toISOString();
  const { data: listing, error: listingError } = await admin
    .from("listings")
    .update(decision === "aprobada" ? { status: "publicada", published_at: now } : { status: "rechazada" })
    .eq("id", v.listing_id)
    .eq("status", "revision_manual")
    .select("id")
    .maybeSingle();
  if (listingError || !listing) return { ok: false, error: "La publicación cambió mientras la revisabas (quizás la retiraron)." };
  if (decision === "rechazada") await admin.from("tickets").update({ status: "rechazada" }).eq("id", v.ticket_id).eq("status", "activa");
  await admin
    .from("verifications")
    .update({ reviewer_id: user.id, review_decision: decision, review_note: note || null, reviewed_at: now })
    .eq("id", verificationId);
  if (decision === "aprobada") updateTag("listings");
  return { ok: true };
}
