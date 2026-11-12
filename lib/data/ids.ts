import { createHash } from "node:crypto";

/**
 * Stable database UUIDs for the seed catalog (RFC 4122 version 5, name-based). The code keeps
 * readable ids ("ev-joaquina", "tt-jr-cancha"); the database uses UUIDs. Deriving one from the
 * other means no lookup table: the same seed id always maps to the same row.
 */
const NAMESPACE = "6f1c2a52-8d0b-4f7e-9a51-3c2d7e5b9a10";

function uuidBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ""), "hex");
}

export function seedUuid(seedId: string): string {
  const hash = createHash("sha1").update(uuidBytes(NAMESPACE)).update(seedId, "utf8").digest();
  const b = Buffer.from(hash.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50; // version 5
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
