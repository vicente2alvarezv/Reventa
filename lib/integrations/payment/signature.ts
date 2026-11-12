import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Webhook signatures: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body">`. The timestamp bounds
 * replays to a 5-minute window; webhook_events dedupes anything replayed inside it.
 */
export const SIGNATURE_HEADER = "x-revent-signature";
const TOLERANCE_S = 300;

export function sign(body: string, secret: string, now = Math.floor(Date.now() / 1000)): string {
  const mac = createHmac("sha256", secret).update(`${now}.${body}`).digest("hex");
  return `t=${now},v1=${mac}`;
}

export function verify(body: string, header: string | null, secret: string, now = Math.floor(Date.now() / 1000)): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || !parts.v1 || Math.abs(now - t) > TOLERANCE_S) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${body}`).digest("hex"), "hex");
  const given = Buffer.from(parts.v1, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
