import { timingSafeEqual } from "node:crypto";
import { adminClient } from "@/lib/db/server";
import { flushEmailOutbox } from "@/lib/notify-email";
import { serverEnv } from "@/lib/server-env";

/**
 * Periodic work, called by Vercel Cron (vercel.json) with `Authorization: Bearer CRON_SECRET`:
 * expiries, automatic release (run_jobs) and the e-mail outbox. Idempotent: running it twice
 * changes nothing the second time. The same SQL also runs every five minutes with pg_cron and
 * whenever someone opens Mis entradas, so the site does not depend on this route.
 */
function authorized(request: Request): boolean {
  const secret = serverEnv().CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "no_autorizado" }, { status: 401 });
  const db = adminClient();
  if (!db) return Response.json({ ok: true, skipped: "sin base de datos" });
  const { data, error } = await db.rpc("run_jobs");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const emails = await flushEmailOutbox(db, 50);
  return Response.json({ ok: true, jobs: data, emails });
}
