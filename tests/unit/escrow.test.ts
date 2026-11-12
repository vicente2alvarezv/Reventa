import { describe, expect, it } from "vitest";
import { allowedTransitions, autoReleaseAt, ESCROW_RULES, escrowLabel, TERMINAL, transition, type EscrowActor, type EscrowEvent, type EscrowState } from "@/lib/domain/escrow";

const STATES: EscrowState[] = ["pending_payment", "held", "reissued", "transferred", "checked_in", "disputed", "released", "refunded", "cancelled"];
const EVENTS = Object.keys(ESCROW_RULES) as EscrowEvent[];

describe("escrow: happy paths", () => {
  const run = (steps: [EscrowEvent, EscrowActor][], from: EscrowState = "pending_payment") =>
    steps.reduce<EscrowState>((s, [e, a]) => {
      const r = transition(s, e, a);
      if (!r.ok) throw new Error(`${s} --${e}/${a}--> ${r.error}`);
      return r.to;
    }, from);

  it("allied event: pay → re-issue → check-in → release", () => {
    expect(run([["payment_approved", "provider"], ["reissue_ok", "issuer"], ["checkin", "issuer"], ["release", "system"]])).toBe("released");
  });
  it("non-allied event: pay → seller transfers → auto release after the event", () => {
    expect(run([["payment_approved", "provider"], ["seller_transferred", "seller"], ["auto_release", "system"]])).toBe("released");
  });
  it("re-issue fails → full refund", () => {
    expect(run([["payment_approved", "provider"], ["reissue_failed", "issuer"]])).toBe("refunded");
  });
  it("dispute after transfer → admin refunds", () => {
    expect(run([["payment_approved", "provider"], ["seller_transferred", "seller"], ["dispute_opened", "buyer"], ["dispute_refund", "admin"]])).toBe("refunded");
  });
  it("payment rejected or not paid in time → cancelled", () => {
    expect(run([["payment_rejected", "provider"]])).toBe("cancelled");
    expect(run([["payment_expired", "system"]])).toBe("cancelled");
  });
});

describe("escrow: every invalid move is refused", () => {
  it("terminal states accept nothing", () => {
    for (const s of TERMINAL) for (const e of EVENTS) expect(transition(s, e, "admin")).toEqual({ ok: false, error: "terminado" });
  });
  it("events from the wrong state are refused", () => {
    let refused = 0;
    for (const s of STATES.filter((x) => !TERMINAL.includes(x))) {
      for (const e of EVENTS) {
        if (!ESCROW_RULES[e].from.includes(s)) {
          expect(transition(s, e, ESCROW_RULES[e].actors[0])).toEqual({ ok: false, error: "estado_invalido" });
          refused++;
        }
      }
    }
    expect(refused).toBeGreaterThan(30);
  });
  it("money moves only by the right actor", () => {
    expect(transition("pending_payment", "payment_approved", "buyer")).toEqual({ ok: false, error: "actor_no_permitido" });
    expect(transition("held", "seller_transferred", "buyer")).toEqual({ ok: false, error: "actor_no_permitido" });
    expect(transition("disputed", "dispute_release", "seller")).toEqual({ ok: false, error: "actor_no_permitido" });
    expect(transition("reissued", "auto_release", "seller")).toEqual({ ok: false, error: "actor_no_permitido" });
  });
  it("a seller can never release money to themselves", () => {
    for (const s of STATES) for (const e of ["release", "auto_release", "dispute_release"] as EscrowEvent[]) expect(transition(s, e, "seller").ok).toBe(false);
  });
});

describe("escrow helpers", () => {
  it("lists every allowed transition once", () => {
    const all = allowedTransitions();
    expect(new Set(all.map((t) => `${t.from}:${t.event}`)).size).toBe(all.length);
    expect(all).toContainEqual({ from: "held", event: "reissue_ok", to: "reissued" });
  });
  it("auto release is 24 h after the event ends", () => {
    expect(autoReleaseAt("2026-12-12T21:00:00-03:00", "2026-12-13T02:00:00-03:00").toISOString()).toBe("2026-12-14T05:00:00.000Z");
    expect(autoReleaseAt("2026-12-12T21:00:00-03:00").toISOString()).toBe("2026-12-14T06:00:00.000Z");
  });
  it("every state has buyer-facing words", () => {
    for (const s of STATES) expect(escrowLabel(s).title.length).toBeGreaterThan(3);
  });
});
