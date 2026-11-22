import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, errorOf, supabaseLikeDb } from "@/tests/fixtures/supabase-db";

/** Tap counters (0013_button_clicks.sql). */
const ADMIN = "00000000-0000-0000-0000-00000000f009";
const USER = "00000000-0000-0000-0000-00000000f001";
const A = "a0000000-0000-4000-8000-000000000001";
const B = "b0000000-0000-4000-8000-000000000002";
let db: PGlite;

const track = (button: string, visitor: string, device = "movil", place = "portada") =>
  db.query<{ ok: boolean }>(`select public.track_click($1, $2, $3::uuid, $4) as ok`, [button, place, visitor, device]).then((r) => r.rows[0].ok);
const asAdmin = <T>(fn: () => Promise<T>) => asUser(db, ADMIN, fn, { app_metadata: { role: "admin" } });

beforeAll(async () => {
  db = await supabaseLikeDb();
  await db.exec(`insert into auth.users(id,email) values ('${ADMIN}','admin@x.cl'),('${USER}','u@x.cl')`);
}, 60_000);

describe("contadores de botones", () => {
  it("cuenta toques y personas distintas; un doble toque cuenta una vez", async () => {
    await db.exec(`set role anon`);
    try {
      expect(await track("marejada-comprar", A)).toBe(true);
      expect(await track("marejada-comprar", A)).toBe(false); // double tap
      expect(await track("marejada-vender", A)).toBe(true); // another button is another tap
      expect(await track("marejada-comprar", B, "escritorio")).toBe(true);
    } finally {
      await db.exec(`reset role`);
    }
    // A minute later the same person tapping again is one more tap, still one person.
    await db.exec(`update public.button_clicks set created_at = created_at - interval '1 minute'`);
    expect(await track("marejada-comprar", A)).toBe(true);

    const rows = await asAdmin(async () => (await db.query<{ button: string; clicks: number; people: number; today: number; people_today: number; movil: number; escritorio: number }>(`select button, clicks, people, today, people_today, movil, escritorio from public.admin_clicks()`)).rows);
    expect(rows).toEqual([
      { button: "marejada-comprar", clicks: 3, people: 2, today: 3, people_today: 2, movil: 2, escritorio: 1 },
      { button: "marejada-vender", clicks: 1, people: 1, today: 1, people_today: 1, movil: 1, escritorio: 0 },
    ]);
    const daily = await asAdmin(async () => (await db.query<{ button: string; clicks: number; people: number }>(`select button, clicks, people from public.admin_clicks_daily(14)`)).rows);
    expect(daily).toEqual([
      { button: "marejada-comprar", clicks: 3, people: 2 },
      { button: "marejada-vender", clicks: 1, people: 1 },
    ]);
  });

  it("rechaza datos raros sin fallar, y nadie infla los números desde un navegador", async () => {
    expect(await track("DROP TABLE x", A)).toBe(false);
    expect(await track("marejada-comprar", A, "tablet")).toBe(false);
    const flood = "c0000000-0000-4000-8000-000000000003";
    await db.exec(`insert into public.button_clicks (button, visitor, device, created_at) select 'otro-boton', '${flood}', 'movil', now() - interval '1 hour' from generate_series(1, 200)`);
    expect(await track("marejada-vender", flood)).toBe(false);
  });

  it("solo administración ve los totales; la tabla no se lee directo", async () => {
    expect(await errorOf(asUser(db, USER, () => db.query(`select * from public.admin_clicks()`)))).toBe("solo_admin");
    expect(await errorOf(asUser(db, USER, () => db.query(`select * from public.admin_clicks_daily(7)`)))).toBe("solo_admin");
    const seen = await asUser(db, USER, async () => (await db.query<{ n: number }>(`select count(*)::int as n from public.button_clicks`)).rows[0].n);
    expect(seen).toBe(0);
    await db.exec(`set role anon`);
    try {
      expect(await errorOf(db.query(`select * from public.admin_clicks()`))).toMatch(/permission denied/);
    } finally {
      await db.exec(`reset role`);
    }
  });
});
