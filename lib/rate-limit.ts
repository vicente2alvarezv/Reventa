import "server-only";

/**
 * Small in-memory sliding-window limiter. Per server instance only: good enough to stop a
 * script hammering the demo; with Supabase the real limits are counted in the database.
 */
const hits = new Map<string, number[]>();

export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 10_000) hits.clear(); // never grow without bound
  return true;
}
