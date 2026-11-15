"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { currentUser, userClient } from "@/lib/db/server";

export interface HolderRow {
  holder: string;
  ticket_type: string;
  code: string | null;
  channel: string;
  status: string;
  at: string;
}

export type OrganizerResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  sin_permiso: "Tu cuenta no tiene acceso a este evento.",
  tope_invalido: "El tope debe estar entre 0% y 100%.",
};
const explain = (m?: string) => (m && MESSAGES[m.trim()]) || "No pudimos completar la acción. Intenta de nuevo.";

const Settings = z.object({ eventId: z.string().uuid(), capPct: z.number().min(0).max(100), resaleEnabled: z.boolean() });

/** The organizer's cap and resale switch. The SQL function checks membership and records the change. */
export async function updateEventSettings(input: z.input<typeof Settings>): Promise<OrganizerResult> {
  const parsed = Settings.safeParse(input);
  if (!parsed.success) return { ok: false, error: MESSAGES.tope_invalido };
  const sb = await userClient();
  if (!sb || !(await currentUser())) return { ok: false, error: "Tu sesión expiró. Vuelve a entrar." };
  const { error } = await sb.rpc("organizer_update_event", { p_event: parsed.data.eventId, p_cap: parsed.data.capPct, p_resale: parsed.data.resaleEnabled });
  if (error) return { ok: false, error: explain(error.message) };
  updateTag("listings");
  return { ok: true };
}

/** Who holds each resold ticket of an event (traceability). Each read is recorded in the audit log. */
export async function eventHolders(eventId: string): Promise<OrganizerResult<HolderRow[]>> {
  if (!z.string().uuid().safeParse(eventId).success) return { ok: false, error: explain() };
  const sb = await userClient();
  if (!sb || !(await currentUser())) return { ok: false, error: "Tu sesión expiró. Vuelve a entrar." };
  const { data, error } = await sb.rpc("organizer_holders", { p_event: eventId });
  if (error) return { ok: false, error: explain(error.message) };
  return { ok: true, data: (data as HolderRow[] | null) ?? [] };
}
