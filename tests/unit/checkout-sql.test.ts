import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { fromRow, orderGroup, walletOf, type OrderRow } from "@/lib/domain/orders";
import { serviceFee } from "@/lib/domain/pricing";
import { mockIssuer, mockTicketCode } from "@/lib/integrations/issuers/mock";
import { mockPaymentProvider } from "@/lib/integrations/payment/mock";
import { SIGNATURE_HEADER } from "@/lib/integrations/payment/signature";
import { processPaymentWebhook } from "@/lib/payments/process";
import { asUser, errorOf, serverDb, supabaseLikeDb } from "@/tests/fixtures/supabase-db";

/** M3 end to end on embedded Postgres (0011_checkout.sql + lib/payments/process.ts). */
const SELLER = "00000000-0000-0000-0000-00000000c001";
const ADMIN = "00000000-0000-0000-0000-00000000c009";
const EV_ALLIED = "10000000-0000-0000-0000-00000000c001";
const EV_OPEN = "10000000-0000-0000-0000-00000000c002";
const EV_GALA = "10000000-0000-0000-0000-00000000c003";
const TT_A = "20000000-0000-0000-0000-00000000c001";
const TT_O = "20000000-0000-0000-0000-00000000c002";
const TT_G = "20000000-0000-0000-0000-00000000c003";
const SECRET = "test-secret-for-webhooks-123456";
let db: PGlite;
let n = 0;

const provider = mockPaymentProvider(SECRET);

async function newUser(name = "Comprador"): Promise<string> {
  const id = `00000000-0000-0000-0000-${String(700000 + ++n).padStart(12, "0")}`;
  await db.exec(`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values ('${id}','c${n}@x.cl',now(),'{"name":"${name} ${n}"}')`);
  return id;
}
async function listing(event = EV_ALLIED, type = TT_A, price = 64000): Promise<string> {
  const id = `30000000-0000-0000-0000-${String(500000 + ++n).padStart(12, "0")}`;
  await db.exec(`insert into public.listings(id,event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${id}','${event}','${type}','${SELLER}',${price},${price},'publicada')`);
  return id;
}
async function createOrder(buyer: string, l: string, offer?: string): Promise<string> {
  return asUser(db, buyer, async () => (await db.query<{ id: string }>(`select public.create_order('${l}'${offer ? `, '${offer}'` : ""}) as id`)).rows[0].id);
}
/** The checkout action in one call: charge with the mock provider and process its signed event. */
async function pay(orderId: string, issuer = mockIssuer()) {
  const total = (await db.query<{ total: number }>(`select total from public.orders where id = '${orderId}'`)).rows[0].total;
  const req = { orderId, amount: total, description: "t", returnUrl: "https://x/mis-entradas", idempotencyKey: `order:${orderId}` };
  const charge = await provider.createCharge(req);
  const hook = provider.webhookFor(req, charge);
  return { hook, result: await processPaymentWebhook(serverDb(db), provider, issuer, hook.body, new Headers({ [SIGNATURE_HEADER]: hook.signature })) };
}
const one = async <T>(sql: string) => (await db.query<T>(sql)).rows[0];
const feed = (user: string) => asUser(db, user, async () => (await db.query<OrderRow>(`select * from public.my_orders()`)).rows);
const notices = (user: string) => asUser(db, user, async () => (await db.query<{ kind: string; title: string; href: string }>(`select kind, title, href from public.my_notifications()`)).rows);

beforeAll(async () => {
  db = await supabaseLikeDb();
  await db.exec(`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values ('${SELLER}','vende@x.cl',now(),'{"name":"Vendedora"}'),('${ADMIN}','admin@x.cl',now(),'{"name":"Admin"}');
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,allied) values
      ('${EV_ALLIED}','aliado','Festival Aliado','concierto','Movistar Arena','Santiago',now() + interval '20 days',10,true),
      ('${EV_OPEN}','no-aliado','Fiesta Abierta','fiesta','Club','Santiago',now() + interval '20 days',10,false);
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,direct_deal) values ('${EV_GALA}','gala','Gala','fiesta','Botánico','Santiago',now() + interval '20 days',10,true);
    insert into public.ticket_types(id,event_id,name,official_price) values ('${TT_A}','${EV_ALLIED}','General',64000),('${TT_O}','${EV_OPEN}','General',15000),('${TT_G}','${EV_GALA}','General',25500);`);
}, 60_000);

describe("pagar una entrada de un evento aliado", () => {
  it("queda retenida, se reemite al comprador con su código y ambos reciben un aviso", async () => {
    const buyer = await newUser("Ana");
    const l = await listing();
    const o = await createOrder(buyer, l);
    const { result } = await pay(o);
    expect(result).toMatchObject({ ok: true, duplicate: false, state: "reissued" });

    const mine = (await feed(buyer)).find((r) => r.id === o)!;
    expect(mine).toMatchObject({ role: "comprador", state: "reissued", ticket_code: mockTicketCode(o), total: 64000 + serviceFee(64000), allied: true, venue: "Movistar Arena" });
    expect(mine.holder_name).toMatch(/^Ana/);
    // The seller sees the sale but never the code that lets someone in.
    const theirs = (await feed(SELLER)).find((r) => r.id === o)!;
    expect(theirs).toMatchObject({ role: "vendedor", state: "reissued", ticket_code: null });

    expect((await notices(buyer)).map((x) => x.kind).sort()).toEqual(["compra_pagada", "entrada_lista"]);
    expect((await notices(SELLER)).some((x) => x.kind === "venta" && x.title === "Vendiste tu entrada en $64.000")).toBe(true);
    expect((await one<{ status: string }>(`select status from public.listings where id = '${l}'`)).status).toBe("vendida");
  });

  it("el mismo aviso del proveedor dos veces mueve la orden una sola vez", async () => {
    const buyer = await newUser();
    const o = await createOrder(buyer, await listing());
    const { hook } = await pay(o);
    const again = await processPaymentWebhook(serverDb(db), provider, mockIssuer(), hook.body, new Headers({ [SIGNATURE_HEADER]: hook.signature }));
    expect(again).toMatchObject({ ok: true, duplicate: true, state: "reissued" });
    expect((await one<{ n: number }>(`select count(*)::int as n from public.escrow_transactions where order_id = '${o}'`)).n).toBe(2);
    expect((await notices(buyer)).length).toBe(2);
  });

  it("rechaza una firma falsa y un monto que no es el de la orden", async () => {
    const buyer = await newUser();
    const o = await createOrder(buyer, await listing());
    const total = (await one<{ total: number }>(`select total from public.orders where id = '${o}'`)).total;
    const forged = mockPaymentProvider("another-secret-000000000");
    const req = { orderId: o, amount: total, description: "t", returnUrl: "https://x", idempotencyKey: `order:${o}` };
    const bad = forged.webhookFor(req, await forged.createCharge(req));
    expect(await processPaymentWebhook(serverDb(db), provider, mockIssuer(), bad.body, new Headers({ [SIGNATURE_HEADER]: bad.signature }))).toMatchObject({ ok: false, status: 401 });

    const cheap = { ...req, amount: 1000 };
    const low = provider.webhookFor(cheap, await provider.createCharge(cheap));
    expect(await processPaymentWebhook(serverDb(db), provider, mockIssuer(), low.body, new Headers({ [SIGNATURE_HEADER]: low.signature }))).toMatchObject({ ok: false, status: 400, error: "monto_distinto" });
    expect((await one<{ state: string }>(`select state from public.orders where id = '${o}'`)).state).toBe("pending_payment");
  });

  it("si la productora no puede reemitir, se reembolsa y la entrada sale de la venta", async () => {
    const buyer = await newUser();
    const l = await listing();
    const o = await createOrder(buyer, l);
    const { result } = await pay(
      o,
      mockIssuer(() => true),
    );
    expect(result).toMatchObject({ ok: true, state: "refunded" });
    expect((await one<{ status: string }>(`select status from public.listings where id = '${l}'`)).status).toBe("retirada");
    expect((await notices(buyer)).some((x) => x.kind === "reembolso")).toBe(true);
    const view = fromRow((await feed(buyer)).find((r) => r.id === o)!);
    expect(orderGroup(view, Date.now())).toBe("reembolsadas");
    expect(view.reason).toMatch(/no pudo reemitir/);
  });

  it("un pago rechazado cancela la orden y la entrada vuelve a estar publicada", async () => {
    const buyer = await newUser();
    // A total ending in 13 pesos is the mock's declined card.
    const price = 50103;
    expect((price + serviceFee(price)) % 100).toBe(13);
    const l = await listing(EV_ALLIED, TT_A, price);
    const o = await createOrder(buyer, l);
    const { result } = await pay(o);
    expect(result).toMatchObject({ ok: true, state: "cancelled" });
    expect((await one<{ status: string }>(`select status from public.listings where id = '${l}'`)).status).toBe("publicada");
  });
});

describe("evento no aliado, reclamo y resolución", () => {
  it("el vendedor transfiere, el comprador reclama, un admin reembolsa y queda el registro", async () => {
    const buyer = await newUser("Beto");
    const l = await listing(EV_OPEN, TT_O, 15000);
    const o = await createOrder(buyer, l);
    expect((await pay(o)).result).toMatchObject({ ok: true, state: "held" });
    await asUser(db, SELLER, () => db.query(`select public.seller_mark_transferred('${o}')`));
    expect((await notices(buyer)).some((x) => x.kind === "entrada_lista")).toBe(true);

    await asUser(db, buyer, () => db.query(`select public.open_dispute('${o}', 'El código no funcionó en la puerta')`));
    const disputed = (await feed(SELLER)).find((r) => r.id === o)!;
    expect(disputed).toMatchObject({ state: "disputed", dispute_status: "abierta", dispute_reason: "El código no funcionó en la puerta" });

    // Only an admin resolves, and always with a written reason.
    expect(await errorOf(asUser(db, buyer, () => db.query(`select public.resolve_dispute('${o}', 'reembolsar', 'Me lo devuelvo yo mismo')`)))).toBe("solo_admin");
    const asAdmin = (sql: string) => asUser(db, ADMIN, () => db.query(sql), { app_metadata: { role: "admin" } });
    expect(await errorOf(asAdmin(`select public.resolve_dispute('${o}', 'reembolsar', 'corto')`))).toBe("motivo_corto");
    const claimsBefore = (await one<{ c: number }>(`select claims as c from public.profiles where user_id = '${SELLER}'`)).c;
    await asAdmin(`select public.resolve_dispute('${o}', 'reembolsar', 'La ticketera confirmó que el código ya estaba usado.')`);

    const done = (await feed(buyer)).find((r) => r.id === o)!;
    expect(done).toMatchObject({ state: "refunded", dispute_status: "reembolsada", dispute_note: "La ticketera confirmó que el código ya estaba usado." });
    expect((await one<{ c: number }>(`select claims as c from public.profiles where user_id = '${SELLER}'`)).c).toBe(claimsBefore + 1);
    expect(await errorOf(asAdmin(`select public.resolve_dispute('${o}', 'liberar', 'Segunda resolución no permitida')`))).toBe("estado_invalido");
  });

  it("un reclamo liberado le paga al vendedor", async () => {
    const buyer = await newUser();
    const o = await createOrder(buyer, await listing(EV_OPEN, TT_O, 15000));
    await pay(o);
    await asUser(db, buyer, () => db.query(`select public.open_dispute('${o}', 'Creo que no me llegó la entrada')`));
    await asUser(db, ADMIN, () => db.query(`select public.resolve_dispute('${o}', 'liberar', 'El comprador confirmó que sí la tenía.')`), { app_metadata: { role: "admin" } });
    expect((await one<{ state: string }>(`select state from public.orders where id = '${o}'`)).state).toBe("released");
    expect((await notices(SELLER)).some((x) => x.kind === "pago_liberado" && x.title.includes("$15.000"))).toBe(true);
  });
});

describe("ofertas y órdenes", () => {
  it("una oferta aceptada se paga con una orden, nunca directo", async () => {
    const buyer = await newUser();
    const l = await listing(EV_ALLIED, TT_A, 60000);
    const offer = await asUser(db, buyer, async () => (await db.query<{ id: string }>(`select public.make_offer('${l}', 50000) as id`)).rows[0].id);
    expect((await notices(SELLER)).some((x) => x.kind === "oferta_nueva" && x.title.includes("$50.000"))).toBe(true);
    await asUser(db, SELLER, () => db.query(`select public.respond_offer('${offer}', 'aceptar')`));
    expect((await notices(buyer)).some((x) => x.kind === "oferta_aceptada" && x.href === "/mi-perfil#ofertas")).toBe(true);
    expect(await errorOf(asUser(db, buyer, () => db.query(`select public.buyer_offer_action('${offer}', 'pagar')`)))).toBe("usa_orden");

    const o = await createOrder(buyer, l, offer);
    // The offer's 15 minutes run out while the order can still be paid: the listing stays reserved.
    await db.exec(`update public.offers set expires_at = now() - interval '1 second' where id = '${offer}'`);
    await db.query(`select public.expire_offers()`);
    expect((await one<{ status: string }>(`select status from public.listings where id = '${l}'`)).status).toBe("reservada");
  });

  it("una entrada de trato directo no admite órdenes", async () => {
    const buyer = await newUser();
    const l = await listing(EV_GALA, TT_G, 25500);
    expect(await errorOf(createOrder(buyer, l))).toBe("trato_directo");
  });
});

describe("tareas automáticas y billetera", () => {
  it("run_jobs vence lo impago y libera el pago cuando pasó el plazo, una sola vez", async () => {
    const buyer = await newUser();
    const unpaid = await createOrder(buyer, await listing());
    const sold = await createOrder(buyer, await listing());
    await pay(sold);
    await db.exec(`update public.orders set expires_at = now() - interval '1 minute' where id = '${unpaid}'`);
    await db.exec(`update public.orders set release_at = now() - interval '1 minute' where id = '${sold}'`);

    const first = (await one<{ r: { expired_orders: number; released: number } }>(`select public.run_jobs() as r`)).r;
    expect(first).toEqual({ expired_orders: 1, released: 1 });
    expect((await one<{ r: { expired_orders: number; released: number } }>(`select public.run_jobs() as r`)).r).toEqual({ expired_orders: 0, released: 0 });

    const sellerWallet = walletOf((await feed(SELLER)).map(fromRow));
    expect(sellerWallet.available).toBeGreaterThanOrEqual(64000);
    const buyerWallet = walletOf((await feed(buyer)).map(fromRow));
    expect(buyerWallet.held).toBe(0);
  });

  it("la bandeja de correos entrega cada aviso una vez y la marca enviada", async () => {
    const sdb = serverDb(db);
    const first = (await sdb.rpc("email_outbox", { p_limit: 50 })).data as { id: number; email: string }[];
    expect(first.length).toBeGreaterThan(5);
    expect(first.every((r) => r.email.endsWith("@x.cl"))).toBe(true);
    await db.query(`select public.mark_emailed($1::bigint[])`, [first.map((r) => r.id)]);
    expect(((await sdb.rpc("email_outbox", { p_limit: 50 })).data as unknown[]).length).toBe(0);
  });

  it("nadie sin sesión, ni un usuario común, puede llamar a las funciones del servidor", async () => {
    const buyer = await newUser();
    for (const call of ["run_jobs()", "email_outbox(5)", "issue_ticket(gen_random_uuid(), true, 'RVT-AAAAAAAAA', 'k-123456')", "notify(gen_random_uuid(), 'x', 'y', 'z', '/a', 'k')"]) {
      expect(await errorOf(asUser(db, buyer, () => db.query(`select public.${call}`)))).toMatch(/permission denied/);
    }
    await db.exec(`set role anon`);
    try {
      for (const call of ["my_orders()", "my_notifications()", "create_order(gen_random_uuid())", "open_dispute(gen_random_uuid(), 'un motivo largo')"]) {
        expect(await errorOf(db.query(`select * from public.${call}`))).toMatch(/permission denied/);
      }
    } finally {
      await db.exec(`reset role`);
    }
  });

  it("cada persona lee solo sus avisos y sus reclamos", async () => {
    const stranger = await newUser();
    expect((await notices(stranger)).length).toBe(0);
    const seen = await asUser(db, stranger, async () => (await db.query<{ n: number }>(`select (select count(*) from public.disputes)::int + (select count(*) from public.notifications)::int as n`)).rows[0].n);
    expect(seen).toBe(0);
  });
});
