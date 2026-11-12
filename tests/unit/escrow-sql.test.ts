import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { allowedTransitions, ESCROW_RULES } from "@/lib/domain/escrow";
import { serviceFee } from "@/lib/domain/pricing";
import { asUser, errorOf, supabaseLikeDb } from "@/tests/fixtures/supabase-db";

/** M3 database layer (0007_orders_escrow.sql) on embedded Postgres. */
const SELLER = "00000000-0000-0000-0000-00000000e001";
const BUYER = "00000000-0000-0000-0000-00000000e002";
const OTHER = "00000000-0000-0000-0000-00000000e003";
const EV_ALLIED = "10000000-0000-0000-0000-00000000e001";
const EV_OPEN = "10000000-0000-0000-0000-00000000e002";
const TT_A = "20000000-0000-0000-0000-00000000e001";
const TT_O = "20000000-0000-0000-0000-00000000e002";
let db: PGlite;
let n = 0;

async function listing(event = EV_ALLIED, type = TT_A, price = 64000): Promise<string> {
  const id = `30000000-0000-0000-0000-${String(++n).padStart(12, "0")}`;
  await db.exec(`insert into public.listings(id,event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${id}','${event}','${type}','${SELLER}',${price},${price},'publicada')`);
  return id;
}
async function newUser(): Promise<string> {
  const id = `00000000-0000-0000-0000-${String(900000 + ++n).padStart(12, "0")}`;
  await db.exec(`insert into auth.users(id,email,email_confirmed_at) values ('${id}','u${n}@x.cl',now())`);
  return id;
}
/** Each order gets a fresh buyer (a person may hold at most 2 unpaid orders); `lastBuyer` is that buyer. */
let lastBuyer = BUYER;
async function order(l: string, offer?: string, buyer?: string): Promise<string> {
  lastBuyer = buyer ?? (await newUser());
  return asUser(db, lastBuyer, async () => (await db.query<{ id: string }>(`select public.create_order('${l}'${offer ? `, '${offer}'` : ""}) as id`)).rows[0].id);
}
const tx = (o: string, event: string, actor: string, key: string) => db.query<{ s: string }>(`select public.transition_escrow('${o}', '${event}', '${actor}', '${key}') as s`).then((r) => r.rows[0].s);
const state = async (o: string) => (await db.query<{ state: string }>(`select state from public.orders where id = '${o}'`)).rows[0].state;
const listingStatus = async (l: string) => (await db.query<{ status: string }>(`select status from public.listings where id = '${l}'`)).rows[0].status;

beforeAll(async () => {
  db = await supabaseLikeDb();
  await db.exec(`insert into auth.users(id,email,email_confirmed_at) values ('${SELLER}','s@x.cl',now()),('${BUYER}','b@x.cl',now()),('${OTHER}','o@x.cl',now());
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,allied) values
      ('${EV_ALLIED}','aliado','Aliado','concierto','V','Santiago',now() + interval '20 days',10,true),
      ('${EV_OPEN}','no-aliado','No aliado','fiesta','V','Santiago',now() + interval '20 days',10,false);
    insert into public.ticket_types(id,event_id,name,official_price) values ('${TT_A}','${EV_ALLIED}','General',64000),('${TT_O}','${EV_OPEN}','General',15000);`);
}, 60_000);

describe("rules table", () => {
  it("is exactly the state machine in lib/domain/escrow.ts", async () => {
    const rows = (await db.query<{ from_state: string; event: string; to_state: string; actors: string[] }>(`select from_state, event, to_state, actors from public.escrow_rules`)).rows;
    const sql = rows.map((r) => `${r.from_state}|${r.event}|${r.to_state}|${[...r.actors].sort().join(",")}`).sort();
    const ts = allowedTransitions()
      .map((t) => `${t.from}|${t.event}|${t.to}|${[...ESCROW_RULES[t.event].actors].sort().join(",")}`)
      .sort();
    expect(sql).toEqual(ts);
  });
});

describe("service_fee", () => {
  it("is the same rule in SQL and in the site, for every price", async () => {
    const prices = Array.from({ length: 1000 }, (_, i) => 1000 + i * 397);
    const rows = (await db.query<{ p: number; f: number }>(`select p, public.service_fee(p) as f from unnest(array[${prices.join(",")}]::int[]) as p`)).rows;
    for (const r of rows) expect(r.f, `price ${r.p}`).toBe(serviceFee(r.p));
  });
});

describe("create_order", () => {
  it("reserves the listing, charges the same fee as the site, gives 10 minutes", async () => {
    const l = await listing();
    const o = await order(l);
    const row = (await db.query<{ price: number; fee: number; total: number; state: string; mins: number }>(`select price, fee, total, state, (extract(epoch from expires_at - now())/60)::float8 as mins from public.orders where id = '${o}'`)).rows[0];
    expect(row).toMatchObject({ price: 64000, fee: serviceFee(64000), total: 64000 + serviceFee(64000), state: "pending_payment" });
    expect(row.mins).toBeGreaterThan(9);
    expect(await listingStatus(l)).toBe("reservada");
  });
  it("nobody else can buy a reserved listing, and the seller cannot buy their own", async () => {
    const l = await listing();
    await order(l);
    expect(await errorOf(asUser(db, OTHER, () => db.query(`select public.create_order('${l}')`)))).toBe("no_disponible");
    const mine = await listing();
    expect(await errorOf(asUser(db, SELLER, () => db.query(`select public.create_order('${mine}')`)))).toBe("propia");
  });
  it("an accepted offer becomes an order at the agreed amount", async () => {
    const l = await listing(EV_ALLIED, TT_A, 60000);
    const offer = await asUser(db, BUYER, async () => (await db.query<{ id: string }>(`select public.make_offer('${l}', 50000) as id`)).rows[0].id);
    await asUser(db, SELLER, () => db.query(`select public.respond_offer('${offer}', 'aceptar')`));
    const o = await order(l, offer, BUYER);
    expect((await db.query<{ price: number }>(`select price from public.orders where id = '${o}'`)).rows[0].price).toBe(50000);
    await tx(o, "payment_approved", "provider", `pay-${o}`);
    expect((await db.query<{ status: string }>(`select status from public.offers where id = '${offer}'`)).rows[0].status).toBe("pagada");
  });
  it("an unpaid order expires, frees the listing and is recorded", async () => {
    const l = await listing();
    const o = await order(l);
    await db.exec(`update public.orders set expires_at = now() - interval '1 second' where id = '${o}'`);
    await db.query(`select public.expire_orders()`);
    expect(await state(o)).toBe("cancelled");
    expect(await listingStatus(l)).toBe("publicada");
  });
});

describe("transition_escrow", () => {
  it("allied path: approved → re-issued → checked in → released, with side effects", async () => {
    const l = await listing();
    const o = await order(l);
    expect(await tx(o, "payment_approved", "provider", `pay-${o}`)).toBe("held");
    expect(await listingStatus(l)).toBe("vendida");
    expect(await tx(o, "reissue_ok", "issuer", `reissue-${o}`)).toBe("reissued");
    expect(await tx(o, "checkin", "issuer", `checkin-${o}`)).toBe("checked_in");
    const before = (await db.query<{ c: number }>(`select completed_sales as c from public.profiles where user_id = '${SELLER}'`)).rows[0].c;
    expect(await tx(o, "release", "system", `release-${o}`)).toBe("released");
    expect((await db.query<{ c: number }>(`select completed_sales as c from public.profiles where user_id = '${SELLER}'`)).rows[0].c).toBe(before + 1);
    const ledger = (await db.query<{ n: number }>(`select count(*)::int as n from public.escrow_transactions where order_id = '${o}'`)).rows[0].n;
    expect(ledger).toBe(4);
  });
  it("is idempotent: the same webhook twice moves the order once", async () => {
    const o = await order(await listing());
    await tx(o, "payment_approved", "provider", `pay-dup-${o}`);
    expect(await tx(o, "payment_approved", "provider", `pay-dup-${o}`)).toBe("held");
    expect((await db.query<{ n: number }>(`select count(*)::int as n from public.escrow_transactions where order_id = '${o}'`)).rows[0].n).toBe(1);
  });
  it("refuses invalid moves and wrong actors", async () => {
    const o = await order(await listing());
    expect(await errorOf(tx(o, "release", "system", `bad1-${o}`))).toBe("estado_invalido");
    expect(await errorOf(tx(o, "payment_approved", "buyer", `bad2-${o}`))).toBe("actor_no_permitido");
    await tx(o, "payment_rejected", "provider", `rej-${o}`);
    expect(await errorOf(tx(o, "payment_approved", "provider", `late-${o}`))).toBe("estado_invalido");
  });
  it("cannot be called from the browser", async () => {
    const o = await order(await listing());
    expect(await errorOf(asUser(db, lastBuyer, () => db.query(`select public.transition_escrow('${o}', 'payment_approved', 'provider', 'from-browser-1')`)))).toMatch(/permission denied/);
  });
  it("non-allied: only the seller marks the transfer; the buyer can dispute", async () => {
    const l = await listing(EV_OPEN, TT_O, 15000);
    const o = await order(l);
    await tx(o, "payment_approved", "provider", `pay-${o}`);
    expect(await errorOf(asUser(db, lastBuyer, () => db.query(`select public.seller_mark_transferred('${o}')`)))).toBe("no_encontrada");
    await asUser(db, SELLER, () => db.query(`select public.seller_mark_transferred('${o}')`));
    expect(await state(o)).toBe("transferred");
    expect(await errorOf(asUser(db, lastBuyer, () => db.query(`select public.open_dispute('${o}', 'corto')`)))).toBe("motivo_corto");
    await asUser(db, lastBuyer, () => db.query(`select public.open_dispute('${o}', 'El QR no funcionó en la puerta del evento')`));
    expect(await state(o)).toBe("disputed");
    expect(await tx(o, "dispute_refund", "admin", `refund-${o}`)).toBe("refunded");
  });
  it("allied events cannot be 'transferred' by hand", async () => {
    const o = await order(await listing());
    await tx(o, "payment_approved", "provider", `pay-${o}`);
    expect(await errorOf(asUser(db, SELLER, () => db.query(`select public.seller_mark_transferred('${o}')`)))).toBe("reemision_oficial");
  });
});

describe("privacy and audit", () => {
  it("orders and the ledger are visible only to buyer and seller", async () => {
    const o = await order(await listing());
    const seen = await asUser(db, OTHER, async () => (await db.query<{ n: number }>(`select count(*)::int as n from public.orders where id = '${o}'`)).rows[0].n);
    expect(seen).toBe(0);
    const feed = await asUser(db, SELLER, async () => (await db.query<{ role: string }>(`select role from public.my_orders() where id = '${o}'`)).rows);
    expect(feed).toEqual([{ role: "vendedor" }]);
  });
  it("the audit log chain is intact and cannot be edited", async () => {
    expect((await db.query<{ broken: number | null }>(`select public.audit_verify() as broken`)).rows[0].broken).toBeNull();
    expect(await errorOf(db.query(`update public.audit_log set action = 'x' where id = 1`))).toMatch(/append-only/);
    expect(await errorOf(db.query(`delete from public.audit_log`))).toMatch(/append-only/);
    // Tampering with a row (bypassing the trigger) is detected.
    await db.exec(`alter table public.audit_log disable trigger audit_log_no_update; update public.audit_log set after = '{"state":"released"}' where id = 2; alter table public.audit_log enable trigger audit_log_no_update;`);
    expect((await db.query<{ broken: number | null }>(`select public.audit_verify() as broken`)).rows[0].broken).toBe(2);
  });
  it("webhooks are recorded once", async () => {
    const first = (await db.query<{ r: boolean }>(`select public.record_webhook('mock', 'evt_1', '{}') as r`)).rows[0].r;
    const again = (await db.query<{ r: boolean }>(`select public.record_webhook('mock', 'evt_1', '{}') as r`)).rows[0].r;
    expect([first, again]).toEqual([true, false]);
  });
});
