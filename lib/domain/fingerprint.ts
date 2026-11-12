/**
 * Ticket fingerprints. Pure helpers: hashing lives in the caller (Web Crypto or node:crypto).
 *
 * - The code fingerprint is a SHA-256 of the decoded QR payload, normalized so the same code
 *   read twice (different screenshot, different scale) gives the same value.
 * - The perceptual hash (pHash/dHash, 64 bits as 16 hex chars) catches the same screenshot
 *   re-encoded, cropped a little or with the QR blurred out.
 */

/** Trim, drop invisible characters and unify line endings. Case is kept: QR payloads are case-sensitive. */
export function normalizeCodePayload(payload: string): string {
  return payload
    .replace(/[​-‍﻿]/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

const POPCOUNT = Array.from({ length: 16 }, (_, n) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1));

/** Number of differing bits between two 64-bit hashes written as 16 hex chars. */
export function hammingDistance(a: string, b: string): number {
  if (!/^[0-9a-f]{16}$/.test(a) || !/^[0-9a-f]{16}$/.test(b)) throw new RangeError("hashes must be 16 lowercase hex chars");
  let d = 0;
  for (let i = 0; i < 16; i++) d += POPCOUNT[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return d;
}

/**
 * Two images whose hashes differ in at most this many of 64 bits are treated as the same
 * picture. 10 tolerates re-compression and small crops; unrelated tickets of the same
 * ticketing company usually sit above 18 because the QR and the text differ.
 */
export const NEAR_DUPLICATE_BITS = 10;

export function isNearDuplicate(a: string, b: string, maxBits = NEAR_DUPLICATE_BITS): boolean {
  return hammingDistance(a, b) <= maxBits;
}

export interface Fingerprinted {
  codeFingerprint: string | null;
  phash: string;
}

/**
 * Whether `candidate` looks like a copy of one already listed. The QR is the ticket's identity:
 * two tickets with different readable codes are different tickets, however alike they look
 * (same ticketing template, same event). Image similarity only matters when a code is missing
 * on either side — the usual trick of cropping or blurring the QR of a screenshot already sold.
 */
export function looksLikeRelisting(candidate: Fingerprinted, listed: Fingerprinted[], maxBits = NEAR_DUPLICATE_BITS): boolean {
  return listed.some(
    (l) => (candidate.codeFingerprint === null || l.codeFingerprint === null) && l.codeFingerprint !== candidate.codeFingerprint && isNearDuplicate(l.phash, candidate.phash, maxBits),
  );
}

/** Builds a 64-bit hash from 64 booleans (row-major), as 16 lowercase hex chars. */
export function bitsToHex(bits: boolean[]): string {
  if (bits.length !== 64) throw new RangeError("expected 64 bits");
  let out = "";
  for (let i = 0; i < 64; i += 4) {
    out += ((bits[i] ? 8 : 0) | (bits[i + 1] ? 4 : 0) | (bits[i + 2] ? 2 : 0) | (bits[i + 3] ? 1 : 0)).toString(16);
  }
  return out;
}

/**
 * Difference hash from a 9×8 grayscale thumbnail (row-major, 72 values): each bit says whether
 * a pixel is brighter than its right neighbour. Robust to scale, compression and brightness.
 */
export function dHashFromGray9x8(gray: ArrayLike<number>): string {
  if (gray.length !== 72) throw new RangeError("expected a 9×8 grayscale thumbnail");
  const bits: boolean[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) bits.push(gray[y * 9 + x] > gray[y * 9 + x + 1]);
  }
  return bitsToHex(bits);
}
