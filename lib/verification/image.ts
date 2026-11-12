import "server-only";
import { createHash } from "node:crypto";
import jsQR from "jsqr";
import sharp from "sharp";
import { dHashFromGray9x8, normalizeCodePayload } from "@/lib/domain/fingerprint";

export interface ImageSignals {
  width: number;
  height: number;
  /** Decoded QR payload, normalized; null when none was found. */
  codePayload: string | null;
  /** SHA-256 hex of the normalized payload. */
  codeFingerprint: string | null;
  /** 64-bit difference hash, 16 hex chars. */
  phash: string;
  /** Re-encoded image (EXIF and any hidden payload stripped) for storage and the vision model. */
  clean: Buffer;
  cleanMime: "image/jpeg";
}

/** Longest side sent to the vision model and stored: enough to read small print, light on 4G. */
const MAX_SIDE = 1600;

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function tryDecode(img: ReturnType<typeof sharp>, width: number): Promise<string | null> {
  const { data, info } = await img.clone().resize({ width, withoutEnlargement: false }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hit = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), info.width, info.height, { inversionAttempts: "attemptBoth" });
  return hit?.data ? hit.data : null;
}

/**
 * Reads an uploaded ticket image: size, QR code, perceptual hash, and a clean re-encode.
 * QR decoding is tried at a few scales because phone screenshots are huge and jsQR prefers
 * the code at ~200–600 px.
 */
export async function analyzeImage(input: Buffer): Promise<ImageSignals> {
  const base = sharp(input, { failOn: "error", limitInputPixels: 40_000_000 }).rotate();
  const meta = await base.metadata();
  const width = meta.autoOrient?.width ?? meta.width ?? 0;
  const height = meta.autoOrient?.height ?? meta.height ?? 0;
  if (!width || !height) throw new Error("unreadable image");

  let payload: string | null = null;
  for (const w of [Math.min(width, 1000), 700, 1400, 450]) {
    payload = await tryDecode(base, w);
    if (payload) break;
  }

  const thumb = await base.clone().flatten({ background: "#ffffff" }).greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  if (thumb.length !== 72) throw new Error(`unexpected thumbnail size ${thumb.length}`);
  const phash = dHashFromGray9x8(thumb);

  const clean = await base
    .clone()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();

  const codePayload = payload ? normalizeCodePayload(payload) : null;
  return {
    width,
    height,
    codePayload,
    codeFingerprint: codePayload ? sha256Hex(codePayload) : null,
    phash,
    clean,
    cleanMime: "image/jpeg",
  };
}
