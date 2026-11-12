/**
 * Escrow state machine for an order (PLAN §4). Pure: the database function transition_escrow()
 * enforces the same table (supabase/migrations/0007_orders_escrow.sql) and a test keeps them equal.
 *
 *   pending_payment ──payment_approved──▶ held ──reissue_ok──▶ reissued ──checkin──▶ checked_in ──release──▶ released
 *         │                                │  └─seller_transferred─▶ transferred ──auto_release──▶ released
 *         └─payment_rejected/expired─▶ cancelled  └─reissue_failed─▶ refunded
 *   held | reissued | transferred | checked_in ──dispute_opened──▶ disputed ──▶ refunded | released
 *
 * Allied events (official re-issue) go through `reissued`; non-allied ones through `transferred`
 * and release 24 h after the event ends if nobody disputes.
 */

export type EscrowState = "pending_payment" | "held" | "reissued" | "transferred" | "checked_in" | "disputed" | "released" | "refunded" | "cancelled";

export type EscrowEvent =
  | "payment_approved"
  | "payment_rejected"
  | "payment_expired"
  | "reissue_ok"
  | "reissue_failed"
  | "seller_transferred"
  | "checkin"
  | "release"
  | "auto_release"
  | "dispute_opened"
  | "dispute_refund"
  | "dispute_release";

export type EscrowActor = "system" | "provider" | "buyer" | "seller" | "admin" | "issuer";

interface Rule {
  from: EscrowState[];
  to: EscrowState;
  /** Who may trigger it. The database checks the same thing against auth.uid() / role. */
  actors: EscrowActor[];
}

export const ESCROW_RULES: Record<EscrowEvent, Rule> = {
  payment_approved: { from: ["pending_payment"], to: "held", actors: ["provider"] },
  payment_rejected: { from: ["pending_payment"], to: "cancelled", actors: ["provider"] },
  payment_expired: { from: ["pending_payment"], to: "cancelled", actors: ["system"] },
  reissue_ok: { from: ["held"], to: "reissued", actors: ["issuer"] },
  reissue_failed: { from: ["held"], to: "refunded", actors: ["issuer"] },
  seller_transferred: { from: ["held"], to: "transferred", actors: ["seller"] },
  checkin: { from: ["reissued", "transferred"], to: "checked_in", actors: ["issuer", "admin"] },
  release: { from: ["checked_in"], to: "released", actors: ["system"] },
  auto_release: { from: ["reissued", "transferred"], to: "released", actors: ["system"] },
  dispute_opened: { from: ["held", "reissued", "transferred", "checked_in"], to: "disputed", actors: ["buyer"] },
  dispute_refund: { from: ["disputed"], to: "refunded", actors: ["admin"] },
  dispute_release: { from: ["disputed"], to: "released", actors: ["admin"] },
};

export const TERMINAL: EscrowState[] = ["released", "refunded", "cancelled"];

export type TransitionError = "estado_invalido" | "actor_no_permitido" | "terminado";

export function transition(state: EscrowState, event: EscrowEvent, actor: EscrowActor): { ok: true; to: EscrowState } | { ok: false; error: TransitionError } {
  if (TERMINAL.includes(state)) return { ok: false, error: "terminado" };
  const rule = ESCROW_RULES[event];
  if (!rule.from.includes(state)) return { ok: false, error: "estado_invalido" };
  if (!rule.actors.includes(actor)) return { ok: false, error: "actor_no_permitido" };
  return { ok: true, to: rule.to };
}

/** Every (from, event, to) the machine allows, flattened: used to compare with the SQL table. */
export function allowedTransitions(): { from: EscrowState; event: EscrowEvent; to: EscrowState }[] {
  return (Object.entries(ESCROW_RULES) as [EscrowEvent, Rule][]).flatMap(([event, r]) => r.from.map((from) => ({ from, event, to: r.to })));
}

/** When an untouched order is released automatically: 24 h after the event ends (start + 6 h if unknown). */
export function autoReleaseAt(eventStartsAt: string, eventEndsAt?: string): Date {
  const end = eventEndsAt ? Date.parse(eventEndsAt) : Date.parse(eventStartsAt) + 6 * 3_600_000;
  return new Date(end + 24 * 3_600_000);
}

/** Minutes a buyer has to pay once an order is created (the listing is reserved meanwhile). */
export const PAYMENT_WINDOW_MIN = 10;

/** Buyer-facing words for each state (Mis entradas). */
export function escrowLabel(state: EscrowState): { title: string; detail: string } {
  switch (state) {
    case "pending_payment":
      return { title: "Esperando el pago", detail: "Tienes 10 minutos para pagar. La entrada está reservada para ti." };
    case "held":
      return { title: "Pago retenido", detail: "Tu plata está guardada. El vendedor todavía no recibe nada." };
    case "reissued":
      return { title: "Lista para usar", detail: "La entrada está a tu nombre con un código nuevo. El pago sigue retenido hasta que entres." };
    case "transferred":
      return { title: "Lista para usar", detail: "El vendedor te transfirió la entrada. Si no puedes entrar, repórtalo y te devolvemos el total." };
    case "checked_in":
      return { title: "Entraste al evento", detail: "Listo. Ahora se libera el pago al vendedor." };
    case "disputed":
      return { title: "En revisión", detail: "Estamos revisando tu reclamo. Tu plata sigue retenida." };
    case "released":
      return { title: "Completada", detail: "El vendedor recibió el pago." };
    case "refunded":
      return { title: "Reembolsada", detail: "Te devolvimos el total. Al vendedor no se le pagó nada." };
    case "cancelled":
      return { title: "Cancelada", detail: "No se hizo el pago. No se cobró nada." };
  }
}
