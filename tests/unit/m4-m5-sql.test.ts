import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { maskContact } from "@/lib/domain/chat";
import { asUser, errorOf, supabaseLikeDb } from "@/tests/fixtures/supabase-db";

/** M4 and M5 database layer (0012_waitlist_reviews_chat_panels.sql) on embedded Postgres. */
const SELLER = "00000000-0000-0000-0000-00000000d001";
const BUYER = "00000000-0000-0000-0000-00000000d002";
const OTHER = "00000000-0000-0000-0000-00000000d003";
const ADMIN = "00000000-0000-0000-0000-00000000d009";
const ORG = "40000000-0000-0000-0000-00000000d001";
const EV = "10000000-0000-0000-0000-00000000d001";
const EV_GALA = "10000000-0000-0000-0000-00000000d002";
const TT = "20000000-0000-0000-0000-00000000d001";
const TT_G = "20000000-0000-0000-0000-00000000d002";
let db: PGlite;
let n = 0;

const admin = { app_metadata: { role: "admin" } };
const one = async <T>(sql: string) => (await db.query<T>(sql)).rows[0];
const rows = async <T>(sql: string) => (await db.query<T>(sql)).rows;
const kinds = (user: string) => asUser(db, user, async () => (await rows<{ kind: string }>(`select kind from public.my_notifications()`)).map((r) => r.kind));

async function listing(price = 30000, event = EV, type = TT, status = "publicada"): Promise<string> {
  const id = `30000000-0000-0000-0000-${String(800000 + ++n).padStart(12, "0")}`;
  await db.exec(`insert into public.listings(id,event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${id}','${event}','${type}','${SELLER}',${price},${price},'${status}')`);
  return id;
}
/** A paid order, optionally taken all the way to "released". */
async function order(buyer = BUYER, released = false): Promise<string> {
  const l = await listing();
  const o = await asUser(db, buyer, async () => (await db.query<{ id: string }>(`select public.create_order('${l}') as id`)).rows[0].id);
  await db.exec(`select public.transition_escrow('${o}', 'payment_approved', 'provider', 'pay-${o}')`);
  await asUser(db, SELLER, () => db.query(`select public.seller_mark_transferred('${o}')`));
  if (released) await db.exec(`select public.transition_escrow('${o}', 'auto_release', 'system', 'rel-${o}')`);
  return o;
}

beforeAll(async () => {
  db = await supabaseLikeDb();
  await db.exec(`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
      ('${SELLER}','vende@x.cl',now(),'{"name":"Sofía Vendedora"}'),('${BUYER}','compra@x.cl',now(),'{"name":"Benjamín Rojas"}'),
      ('${OTHER}','otra@x.cl',now(),'{"name":"Otra Persona"}'),('${ADMIN}','admin@x.cl',now(),'{"name":"Admin"}');
    insert into public.organizers(id,name) values ('${ORG}','CAAE UC');
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,organizer_id) values ('${EV}','fiesta','Fiesta','fiesta','Club','Santiago',now() + interval '20 days',10,'${ORG}');
    insert into public.events(id,slug,name,category,venue,city,starts_at,cap_pct,organizer_id,direct_deal) values ('${EV_GALA}','gala','Gala','fiesta','Botánico','Santiago',now() + interval '20 days',10,'${ORG}',true);
    insert into public.ticket_types(id,event_id,name,official_price) values ('${TT}','${EV}','General',30000),('${TT_G}','${EV_GALA}','General',25500);`);
}, 60_000);

describe("lista de espera", () => {
  it("avisa cuando se publica una entrada, respeta el precio máximo y no molesta al vendedor", async () => {
    await asUser(db, BUYER, () => db.query(`select public.join_waitlist('fiesta')`));
    await asUser(db, OTHER, () => db.query(`select public.join_waitlist('fiesta', 20000)`));
    await asUser(db, SELLER, () => db.query(`select public.join_waitlist('fiesta')`));
    const l = await listing(30000, EV, TT, "revision_manual");
    expect(await kinds(BUYER)).not.toContain("lista_espera");
    await db.exec(`update public.listings set status = 'publicada' where id = '${l}'`);
    expect(await kinds(BUYER)).toContain("lista_espera");
    expect(await kinds(OTHER)).not.toContain("lista_espera"); // 30.000 is above their 20.000
    expect(await kinds(SELLER)).not.toContain("lista_espera");
    const notice = await asUser(db, BUYER, () => one<{ body: string; href: string }>(`select body, href from public.my_notifications() where kind = 'lista_espera'`));
    expect(notice).toEqual({ body: "General a $32.990 en total. Las entradas se van rápido.", href: "/evento/fiesta" });
  });

  it("no repite el aviso dentro de la misma hora, y se puede salir de la lista", async () => {
    await listing(15000);
    expect((await kinds(BUYER)).filter((k) => k === "lista_espera").length).toBe(1);
    expect(await kinds(OTHER)).toContain("lista_espera"); // first alert for them: 15.000 fits
    const mine = await asUser(db, BUYER, () => rows<{ event_slug: string }>(`select event_slug from public.my_waitlist()`));
    expect(mine).toEqual([{ event_slug: "fiesta" }]);
    await asUser(db, BUYER, () => db.query(`select public.leave_waitlist('fiesta')`));
    expect(await asUser(db, BUYER, () => rows(`select * from public.my_waitlist()`))).toEqual([]);
    expect(await errorOf(asUser(db, BUYER, () => db.query(`select public.join_waitlist('no-existe')`)))).toBe("evento_no_disponible");
  });
});

describe("ocultar datos de contacto", () => {
  const samples = [
    "Hola, ¿a qué hora nos juntamos?",
    "Escríbeme al +56 9 1234 5678 mejor",
    "mi wsp es 912345678",
    "mándame un correo a sofia.vende@gmail.com",
    "búscame en instagram.com/sofi.vende o @sofi_vende",
    "te paso el link https://wa.me/56912345678?text=hola",
    "La entrada costó $25.500 y la vendo en 30.000",
    "Mesa 12, sector B, fila 3",
    "www.otro-sitio.cl/entradas es más barato",
  ];
  it("es la misma regla en la base de datos y en el sitio", async () => {
    for (const s of samples) {
      const sql = (await db.query<{ m: string }>(`select public.mask_contact($1) as m`, [s])).rows[0].m;
      expect(sql, s).toBe(maskContact(s));
    }
  });
  it("oculta teléfonos, correos, enlaces y usuarios, y deja los precios", () => {
    expect(maskContact(samples[1])).toBe("Escríbeme al ••• mejor");
    expect(maskContact(samples[3])).toBe("mándame un correo a •••");
    expect(maskContact(samples[4])).toBe("búscame en ••• o •••");
    expect(maskContact(samples[6])).toBe(samples[6]);
    expect(maskContact(samples[7])).toBe(samples[7]);
  });
});

describe("chat privado por compra", () => {
  it("solo las dos partes conversan; el otro nunca ve el dato de contacto, el admin sí", async () => {
    const o = await order();
    const flagged = await asUser(db, BUYER, () => one<{ f: boolean }>(`select public.send_order_message('${o}', 'Hola, mi número es 9 8765 4321') as f`));
    expect(flagged.f).toBe(true);
    await asUser(db, SELLER, () => db.query(`select public.send_order_message('${o}', 'Ya te la transferí, revisa tu cuenta')`));

    const seen = await asUser(db, SELLER, () => rows<{ mine: boolean; body: string; masked: boolean }>(`select mine, body, masked from public.order_chat('${o}')`));
    expect(seen).toEqual([
      { mine: false, body: "Hola, mi número es •••", masked: true },
      { mine: true, body: "Ya te la transferí, revisa tu cuenta", masked: false },
    ]);
    expect(await errorOf(asUser(db, OTHER, () => db.query(`select * from public.order_chat('${o}')`)))).toBe("no_encontrada");
    expect(await errorOf(asUser(db, OTHER, () => db.query(`select public.send_order_message('${o}', 'hola')`)))).toBe("no_encontrada");
    // The table itself gives parties nothing (the original text lives there).
    expect((await asUser(db, SELLER, () => one<{ n: number }>(`select count(*)::int as n from public.order_messages`))).n).toBe(0);
    expect(await kinds(SELLER)).toContain("mensaje");

    expect(await errorOf(asUser(db, BUYER, () => db.query(`select * from public.admin_order_chat('${o}')`)))).toBe("solo_admin");
    const original = await asUser(db, ADMIN, () => rows<{ body_original: string; from_buyer: boolean }>(`select body_original, from_buyer from public.admin_order_chat('${o}')`), admin);
    expect(original[0]).toEqual({ body_original: "Hola, mi número es 9 8765 4321", from_buyer: true });
  });
});

describe("reseñas", () => {
  it("solo el comprador de una compra completada, una vez; el vendedor responde; se ven en público sin datos", async () => {
    const pending = await order();
    expect(await errorOf(asUser(db, BUYER, () => db.query(`select public.leave_review('${pending}', 5, 'bien')`)))).toBe("aun_no");
    const o = await order(BUYER, true);
    expect(await errorOf(asUser(db, OTHER, () => db.query(`select public.leave_review('${o}', 5, 'yo no compré')`)))).toBe("no_encontrada");
    expect(await errorOf(asUser(db, BUYER, () => db.query(`select public.leave_review('${o}', 6, '')`)))).toBe("nota_invalida");
    await asUser(db, BUYER, () => db.query(`select public.leave_review('${o}', 4, 'Todo bien, me escribió al 912345678 y llegó al tiro')`));
    expect(await errorOf(asUser(db, BUYER, () => db.query(`select public.leave_review('${o}', 1, 'otra')`)))).toBe("ya_opinaste");
    await asUser(db, SELLER, () => db.query(`select public.reply_review('${o}', 'Gracias, que disfrutes')`));
    expect(await errorOf(asUser(db, SELLER, () => db.query(`select public.reply_review('${o}', 'Otra respuesta')`)))).toBe("no_encontrada");

    await db.exec(`set role anon`);
    try {
      const pub = await rows<{ rating: number; comment: string; buyer_name: string; seller_reply: string }>(`select rating, comment, buyer_name, seller_reply from public.seller_reviews('${SELLER}')`);
      expect(pub).toEqual([{ rating: 4, comment: "Todo bien, me escribió al ••• y llegó al tiro", buyer_name: "Benjamín R.", seller_reply: "Gracias, que disfrutes" }]);
      const avg = await rows<{ rating_avg: number; review_count: number }>(`select rating_avg, review_count from public.seller_ratings(array['${SELLER}']::uuid[])`);
      expect(avg).toEqual([{ rating_avg: 4, review_count: 1 }]);
    } finally {
      await db.exec(`reset role`);
    }
    expect(await kinds(SELLER)).toContain("resena");
  });
});

describe("panel de la productora", () => {
  it("solo los miembros lo ven; cambiar el tope queda registrado y lo aplica la base de datos", async () => {
    expect(await errorOf(asUser(db, OTHER, () => db.query(`select * from public.organizer_events('${ORG}')`)))).toBe("sin_permiso");
    expect(await errorOf(asUser(db, OTHER, () => db.query(`select public.admin_set_organizer_member('${ORG}', 'otra@x.cl', 'owner')`)))).toBe("solo_admin");
    await asUser(db, ADMIN, () => db.query(`select public.admin_set_organizer_member('${ORG}', 'OTRA@x.cl', 'owner')`), admin);
    expect(await errorOf(asUser(db, ADMIN, () => db.query(`select public.admin_set_organizer_member('${ORG}', 'nadie@x.cl', 'owner')`), admin))).toBe("cuenta_no_existe");

    const orgs = await asUser(db, OTHER, () => rows<{ name: string; role: string }>(`select name, role from public.my_organizations()`));
    expect(orgs).toEqual([{ name: "CAAE UC", role: "owner" }]);
    const events = await asUser(db, OTHER, () => rows<{ slug: string; sold: number; volume: number; waiting: number; cap_pct: string }>(`select slug, sold, volume, waiting, cap_pct from public.organizer_events('${ORG}')`));
    const fiesta = events.find((e) => e.slug === "fiesta")!;
    expect(fiesta.sold).toBeGreaterThanOrEqual(3);
    expect(fiesta.volume).toBe(fiesta.sold * 30000);
    expect(Number(fiesta.cap_pct)).toBe(10);

    await asUser(db, OTHER, () => db.query(`select public.organizer_update_event('${EV}', 0, true)`));
    expect(await errorOf(db.query(`insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${EV}','${TT}','${SELLER}',31000,30000,'publicada')`))).toMatch(/exceeds cap/);
    await asUser(db, OTHER, () => db.query(`select public.organizer_update_event('${EV}', 10, false)`));
    expect(await errorOf(db.query(`insert into public.listings(event_id,ticket_type_id,seller_id,price,paid_price,status) values ('${EV}','${TT}','${SELLER}',30000,30000,'publicada')`))).toMatch(/resale is disabled/);
    await asUser(db, OTHER, () => db.query(`select public.organizer_update_event('${EV}', 10, true)`));
    expect((await one<{ n: number }>(`select count(*)::int as n from public.audit_log where action = 'organizer.settings'`)).n).toBe(3);

    const holders = await asUser(db, OTHER, () => rows<{ holder: string; channel: string }>(`select holder, channel from public.organizer_holders('${EV}')`));
    expect(holders.length).toBeGreaterThanOrEqual(3);
    expect(holders.every((h) => h.channel === "Pago protegido" && h.holder === "Benjamín Rojas")).toBe(true);
    expect(await errorOf(asUser(db, BUYER, () => db.query(`select * from public.organizer_holders('${EV}')`)))).toBe("sin_permiso");
  });

  it("los tratos directos vendidos de la Gala aparecen en la trazabilidad", async () => {
    const l = await listing(25500, EV_GALA, TT_G);
    await db.exec(`update public.profiles set phone = '+56911111111' where user_id = '${BUYER}'; update public.profiles set phone = '+56922222222' where user_id = '${SELLER}';`);
    const deal = await asUser(db, BUYER, async () => (await db.query<{ id: string }>(`select public.request_direct_deal('${l}', 'v1') as id`)).rows[0].id);
    expect(await kinds(SELLER)).toContain("trato_reserva");
    await asUser(db, BUYER, () => db.query(`select public.close_direct_deal('${deal}', 'recibida')`));
    expect(await kinds(SELLER)).toContain("trato_recibida");
    await asUser(db, SELLER, () => db.query(`select public.close_direct_deal('${deal}', 'vendida')`));
    const gala = (await asUser(db, OTHER, () => rows<{ slug: string; sold: number; volume: number }>(`select slug, sold, volume from public.organizer_events('${ORG}')`))).find((e) => e.slug === "gala")!;
    expect(gala).toMatchObject({ sold: 1, volume: 25500 });
    const holders = await asUser(db, OTHER, () => rows<{ channel: string }>(`select channel from public.organizer_holders('${EV_GALA}')`));
    expect(holders).toEqual([{ channel: "Trato directo" }]);
  });
});

describe("panel de administración", () => {
  it("métricas, reclamos y exportación solo para admins", async () => {
    for (const fn of ["admin_metrics()", "admin_disputes()", "admin_orders_export()", "admin_organizers()"]) {
      expect(await errorOf(asUser(db, BUYER, () => db.query(`select * from public.${fn}`)))).toBe("solo_admin");
    }
    const o = await order();
    await asUser(db, BUYER, () => db.query(`select public.open_dispute('${o}', 'No me llegó nada a la cuenta')`));
    const disputes = await asUser(db, ADMIN, () => rows<{ order_id: string; status: string; buyer: string; seller: string; event_name: string }>(`select order_id, status, buyer, seller, event_name from public.admin_disputes()`), admin);
    expect(disputes[0]).toEqual({ order_id: o, status: "abierta", buyer: "Benjamín Rojas", seller: "Sofía Vendedora", event_name: "Fiesta" });

    const m = (await asUser(db, ADMIN, () => one<{ m: Record<string, unknown> }>(`select public.admin_metrics() as m`), admin)).m;
    expect(m).toMatchObject({ disputes_open: 1, chat_bypass_attempts: 1, reviews: 1, audit_broken_at: null });
    expect(Number(m.gmv_paid)).toBeGreaterThan(0);
    expect((m.direct_deals as Record<string, number>).vendida).toBe(1);

    const csv = await asUser(db, ADMIN, () => rows<{ state: string; total: number }>(`select state, total from public.admin_orders_export()`), admin);
    expect(csv.length).toBeGreaterThanOrEqual(4);
    expect(csv.every((r) => r.total === 32990)).toBe(true);
  });
});
