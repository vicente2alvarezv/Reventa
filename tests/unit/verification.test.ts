import { describe, expect, it } from "vitest";
import { chileDay, decide, eventNameMatch, type VerificationInput } from "@/lib/domain/verification";
import type { TicketReading } from "@/lib/domain/ticket-reading";

const reading: TicketReading = {
  isTicket: true,
  eventName: "JOAQUINA RIOS - FUEGO LENTO",
  eventDate: "2026-12-12",
  venue: "Movistar Arena",
  ticketType: "Cancha general",
  holderName: "Camila Rojas",
  price: 64000,
  issuer: "PuntoTicket",
  editSignals: [],
  confidence: 0.92,
};

const base: VerificationInput = {
  declared: {
    eventName: "Joaquina Ríos: Fuego Lento",
    eventAliases: ["Joaquina Ríos"],
    eventStartsAt: "2026-12-12T21:00:00-03:00",
    ticketTypeName: "Cancha general",
    paidPrice: 70400,
    officialPrice: 64000,
  },
  codeFound: true,
  duplicates: { codeListedByOther: false, codeListedBySelf: false, nearImage: false },
  reading,
  image: { width: 1170, height: 2532 },
};

describe("decide: approval", () => {
  it("a clean ticket is approved and every step is ok", () => {
    const r = decide(base);
    expect(r.decision).toBe("aprobada");
    expect(r.reasons).toEqual([]);
    expect(r.steps.map((s) => s.status)).toEqual(["ok", "ok", "ok", "ok"]);
    expect(r.riskScore).toBeLessThanOrEqual(30);
  });
  it("paid price with charges within the tolerance is fine", () => {
    expect(decide({ ...base, declared: { ...base.declared, paidPrice: 76800 } }).decision).toBe("aprobada");
  });
  it("a show printed with the next day (after midnight) is fine", () => {
    expect(decide({ ...base, reading: { ...reading, eventDate: "2026-12-13" } }).decision).toBe("aprobada");
  });
});

describe("decide: duplicates (hard block)", () => {
  it("the same code listed by someone else is rejected, whatever else is clean", () => {
    const r = decide({ ...base, duplicates: { ...base.duplicates, codeListedByOther: true } });
    expect(r.decision).toBe("rechazada");
    expect(r.riskScore).toBe(100);
    expect(r.reasons[0]).toMatch(/ya está publicada por otra persona/);
    expect(r.steps.find((s) => s.id === "duplicados")?.status).toBe("error");
  });
  it("listing your own ticket twice is rejected with a different message", () => {
    const r = decide({ ...base, duplicates: { ...base.duplicates, codeListedBySelf: true } });
    expect(r.decision).toBe("rechazada");
    expect(r.reasons[0]).toBe("Ya publicaste esta misma entrada.");
  });
  it("a near-identical image goes to manual review, not rejection", () => {
    const r = decide({ ...base, duplicates: { ...base.duplicates, nearImage: true } });
    expect(r.decision).toBe("revision");
    expect(r.steps.find((s) => s.id === "duplicados")?.status).toBe("alerta");
  });
  it("a duplicate still wins over other review reasons", () => {
    const r = decide({ ...base, codeFound: false, duplicates: { ...base.duplicates, codeListedByOther: true } });
    expect(r.decision).toBe("rechazada");
  });
});

describe("decide: hard rejections", () => {
  it("not a ticket", () => {
    const r = decide({ ...base, reading: { ...reading, isTicket: false } });
    expect(r.decision).toBe("rechazada");
    expect(r.reasons).toContain("El archivo no parece una entrada.");
  });
  it("another event, read with confidence", () => {
    const r = decide({ ...base, reading: { ...reading, eventName: "LOS CONDORES DE NEON" } });
    expect(r.decision).toBe("rechazada");
    expect(r.reasons[0]).toMatch(/no coincide con Joaquina Ríos/);
  });
  it("another date, read with confidence", () => {
    const r = decide({ ...base, reading: { ...reading, eventDate: "2026-11-28" } });
    expect(r.decision).toBe("rechazada");
    expect(r.steps.find((s) => s.id === "datos")?.status).toBe("error");
  });
  it("an event mismatch read with low confidence only goes to review", () => {
    const r = decide({ ...base, reading: { ...reading, eventName: "LOS CONDORES DE NEON", confidence: 0.4 } });
    expect(r.decision).toBe("revision");
  });
});

describe("decide: soft signals go to manual review", () => {
  it("edit signals", () => {
    const r = decide({ ...base, reading: { ...reading, editSignals: ["la fecha usa otra tipografía"] } });
    expect(r.decision).toBe("revision");
    expect(r.reasons[0]).toBe("Posible edición: la fecha usa otra tipografía");
    expect(r.steps.find((s) => s.id === "edicion")?.status).toBe("alerta");
  });
  it("no QR could be read", () => {
    expect(decide({ ...base, codeFound: false }).decision).toBe("revision");
  });
  it("declared paid price far above the printed price (cap gaming)", () => {
    const r = decide({ ...base, declared: { ...base.declared, paidPrice: 120000 } });
    expect(r.decision).toBe("revision");
    expect(r.reasons).toContain("Declaraste haber pagado bastante más que el precio impreso en la entrada.");
  });
  it("model unavailable", () => {
    const r = decide({ ...base, reading: null });
    expect(r.decision).toBe("revision");
    expect(r.riskScore).toBeGreaterThan(30);
  });
  it("low confidence", () => {
    expect(decide({ ...base, reading: { ...reading, confidence: 0.3 } }).decision).toBe("revision");
  });
  it("tiny image", () => {
    expect(decide({ ...base, image: { width: 200, height: 300 } }).decision).toBe("revision");
  });
  it("review never downgrades a rejection", () => {
    const r = decide({ ...base, codeFound: false, reading: { ...reading, isTicket: false } });
    expect(r.decision).toBe("rechazada");
  });
});

describe("eventNameMatch", () => {
  it("matches printed names that are shorter, upper-case or without accents", () => {
    expect(eventNameMatch("JOAQUINA RIOS", "Joaquina Ríos: Fuego Lento", ["Joaquina Ríos"])).toBe(1);
    expect(eventNameMatch("Festival Marea Austral", "Festival Marea Austral 2027")).toBeGreaterThan(0.6);
  });
  it("does not match a different event", () => {
    expect(eventNameMatch("Los Cóndores de Neón", "Joaquina Ríos: Fuego Lento")).toBe(0);
  });
});

describe("chileDay", () => {
  it("uses Chile's calendar day", () => {
    expect(chileDay("2026-12-13T02:30:00Z")).toBe("2026-12-12");
  });
});
