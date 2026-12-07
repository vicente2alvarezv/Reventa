import { describe, expect, it } from "vitest";
import { hasContact, maskContact } from "@/lib/domain/chat";
import { parseCsv, toCsv } from "@/lib/domain/csv";
import { canDispute, fromPurchase, orderGroup, saleLabel, walletOf, type OrderView } from "@/lib/domain/orders";
import { advancePurchase, createPurchase, DEMO_DISPUTE_MS, DEMO_REISSUE_MS, openDemoDispute } from "@/lib/domain/purchases";
import { answerFromFaq, FAQS, findFaq } from "@/lib/domain/support";
import { mockTicketCode } from "@/lib/integrations/issuers/mock";

const NOW = Date.parse("2026-11-15T12:00:00-03:00");
const SOON = "2026-12-12T21:00:00-03:00";
const PAST = "2026-11-01T21:00:00-03:00";

const purchase = (over: Partial<Parameters<typeof createPurchase>[0]> = {}) =>
  createPurchase({ listingId: "l-01", eventSlug: "ev", eventName: "Evento", ticketType: "General", sellerName: "Camila R.", price: 30000, holder: "Macarena", outcome: "ok", ...over }, NOW, "co-1");

function order(over: Partial<OrderView>): OrderView {
  return { id: "o1", source: "real", role: "comprador", state: "held", price: 30000, fee: 2990, total: 32990, listingId: "l", eventSlug: "ev", eventName: "Evento", ticketType: "General", counterpart: "Otra persona", allied: true, holder: "Yo", code: null, createdAt: NOW, updatedAt: NOW, ...over };
}

describe("compras de la demostración como órdenes", () => {
  it("recorre retenido → reemitida, con su código solo cuando está lista", () => {
    const p = purchase();
    expect(fromPurchase(p, NOW, SOON)).toMatchObject({ state: "held", code: null, source: "demo", allied: true });
    const done = advancePurchase(p, NOW + DEMO_REISSUE_MS);
    const o = fromPurchase(done, NOW + DEMO_REISSUE_MS, SOON);
    expect(o).toMatchObject({ state: "reissued", code: done.code });
    expect(orderGroup(o, NOW)).toBe("activas");
    expect(fromPurchase(done, NOW, PAST).state).toBe("released");
  });

  it("una reemisión fallida queda reembolsada con su motivo", () => {
    const failed = advancePurchase(purchase({ outcome: "falla" }), NOW + DEMO_REISSUE_MS);
    const o = fromPurchase(failed, NOW + DEMO_REISSUE_MS, SOON);
    expect(o.state).toBe("refunded");
    expect(o.reason).toMatch(/no pudo reemitir/);
    expect(orderGroup(o, NOW)).toBe("reembolsadas");
  });

  it("reportar un problema deja la compra en revisión y después se reembolsa sola", () => {
    const ready = advancePurchase(purchase(), NOW + DEMO_REISSUE_MS);
    const disputed = openDemoDispute(ready, "  El código no funcionó en la puerta  ", NOW + 10_000);
    expect(fromPurchase(disputed, NOW + 10_000, SOON)).toMatchObject({ state: "disputed", dispute: { reason: "El código no funcionó en la puerta", status: "abierta" } });
    expect(advancePurchase(disputed, NOW + 10_000 + DEMO_DISPUTE_MS - 1)).toBe(disputed);
    const resolved = advancePurchase(disputed, NOW + 10_000 + DEMO_DISPUTE_MS);
    const o = fromPurchase(resolved, NOW + 60_000, SOON);
    expect(o.state).toBe("refunded");
    expect(o.reason).toMatch(/te devolvimos el total/);
    // A second report or a report on a refunded purchase changes nothing.
    expect(openDemoDispute(resolved, "otra vez con el mismo problema", NOW)).toBe(resolved);
  });
});

describe("reglas de las órdenes", () => {
  it("el comprador puede reclamar solo mientras el pago está retenido", () => {
    for (const state of ["held", "reissued", "transferred", "checked_in"] as const) expect(canDispute(order({ state }))).toBe(true);
    for (const state of ["pending_payment", "disputed", "released", "refunded", "cancelled"] as const) expect(canDispute(order({ state }))).toBe(false);
    expect(canDispute(order({ role: "vendedor", state: "held" }))).toBe(false);
  });

  it("agrupa las compras: nunca muestra las que no se pagaron", () => {
    expect(orderGroup(order({ state: "cancelled" }), NOW)).toBeNull();
    expect(orderGroup(order({ state: "pending_payment" }), NOW)).toBe("proceso");
    expect(orderGroup(order({ state: "disputed" }), NOW)).toBe("proceso");
    expect(orderGroup(order({ state: "transferred", startsAt: SOON }), NOW)).toBe("activas");
    expect(orderGroup(order({ state: "transferred", startsAt: PAST }), NOW)).toBe("pasadas");
    expect(orderGroup(order({ state: "released", startsAt: SOON }), NOW)).toBe("pasadas");
  });

  it("billetera: retenido de mis compras, por cobrar y cobrado de mis ventas", () => {
    const w = walletOf([
      order({ id: "a", state: "held" }),
      order({ id: "b", state: "refunded" }),
      order({ id: "c", state: "refunded", source: "demo" }),
      order({ id: "d", state: "pending_payment" }),
      order({ id: "e", role: "vendedor", state: "transferred", price: 50000 }),
      order({ id: "f", role: "vendedor", state: "released", price: 20000 }),
      order({ id: "g", role: "vendedor", state: "refunded", price: 99000 }),
    ]);
    expect(w.held).toBe(32990);
    expect(w.receivable).toBe(50000);
    // Released sales plus demo refunds; a real refund goes back to the card, not to the balance.
    expect(w.available).toBe(20000 + 32990);
    expect(w.movements.map((m) => m.id).sort()).toEqual(["a-pago", "b-pago", "b-reembolso", "c-pago", "c-reembolso", "f-venta"]);
  });

  it("al vendedor se le dice qué le toca hacer según el evento", () => {
    expect(saleLabel(order({ role: "vendedor", state: "held", allied: false })).title).toBe("Pagada: falta que la transfieras");
    expect(saleLabel(order({ role: "vendedor", state: "held", allied: true })).detail).toMatch(/No tienes que hacer nada/);
    expect(saleLabel(order({ role: "vendedor", state: "released" })).title).toBe("Cobrada");
  });

  it("el código de la entrada es estable, legible y pasa la regla de la base de datos", () => {
    const code = mockTicketCode("b7c0d1e2-0000-4000-8000-000000000001");
    expect(code).toBe(mockTicketCode("b7c0d1e2-0000-4000-8000-000000000001"));
    expect(code).toMatch(/^RVT-[2-9A-HJ-NP-Z]{9}$/);
    expect(code).not.toBe(mockTicketCode("b7c0d1e2-0000-4000-8000-000000000002"));
  });
});

describe("chat: datos de contacto", () => {
  it("detecta cuando hay algo que ocultar", () => {
    expect(hasContact("nos vemos en la entrada del recinto")).toBe(false);
    expect(hasContact("hablemos por wsp +56 9 5555 4444")).toBe(true);
    expect(maskContact("ig: @vendo.entradas")).toBe("ig: •••");
  });
});

describe("exportación CSV", () => {
  it("se lee de vuelta idéntica, con comas, comillas, saltos de línea y tildes", () => {
    const rows = [
      ["María José, la de la fila 3", 25500, true, null],
      ['Dijo "gracias"', 0, false, "línea 1\r\nlínea 2"],
    ];
    const csv = toCsv(["Titular", "Precio", "Entró", "Nota"], rows);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(parseCsv(csv)).toEqual([
      ["Titular", "Precio", "Entró", "Nota"],
      ["María José, la de la fila 3", "25500", "sí", ""],
      ['Dijo "gracias"', "0", "no", "línea 1\r\nlínea 2"],
    ]);
  });
  it("un nombre que parece fórmula queda como texto", () => {
    const csv = toCsv(["Titular"], [["=HYPERLINK(\"http://x\")"], ["+56912345678"], ["@usuario"], [-5]]);
    expect(parseCsv(csv).slice(1)).toEqual([["'=HYPERLINK(\"http://x\")"], ["'+56912345678"], ["'@usuario"], ["-5"]]);
  });
});

describe("asistente de ayuda sin IA", () => {
  it("encuentra la respuesta por lo que la gente escribe, con o sin tildes", () => {
    expect(findFaq("cuanto cobran de comision?")?.id).toBe("tarifa");
    expect(findFaq("Quiero ofrecer menos plata por una entrada")?.id).toBe("ofertas");
    expect(findFaq("no pude entrar con mi entrada, quiero un reembolso")?.id).toBe("problema");
    expect(findFaq("¿Cómo vendo mi entrada?")?.id).toBe("como-vender");
    expect(findFaq("¿esto cobra dinero de verdad?")?.id).toBe("pago-real");
    expect(findFaq("no me llega el código para entrar a mi cuenta")?.id).toBe("cuenta");
    expect(findFaq("soy de una productora")?.id).toBe("productoras");
  });
  it("si no sabe, lo dice y manda a reportar el problema", () => {
    const r = answerFromFaq("¿cuál es la capital de Francia?");
    expect(r.source).toBe("nada");
    expect(r.link?.href).toBe("/mis-entradas");
  });
  it("cada entrada tiene respuesta, palabras clave únicas por id y enlaces internos", () => {
    expect(new Set(FAQS.map((f) => f.id)).size).toBe(FAQS.length);
    for (const f of FAQS) {
      expect(f.answer.length, f.id).toBeGreaterThan(60);
      expect(f.keywords.length, f.id).toBeGreaterThan(2);
      if (f.link) expect(f.link.href, f.id).toMatch(/^\//);
      // Every entry is found by its own question.
      expect(findFaq(f.question)?.id, f.question).toBe(f.id);
    }
  });
});
