import { createHash } from "node:crypto";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { hammingDistance, isNearDuplicate } from "@/lib/domain/fingerprint";
import type { DeclaredTicket } from "@/lib/domain/verification";
import { analyzeImage } from "@/lib/verification/image";
import { runVerification, type DuplicateLookup } from "@/lib/verification/pipeline";
import { ticketPng, ticketWithoutCode } from "@/tests/fixtures/tickets";

const declared: DeclaredTicket = {
  eventName: "Joaquina Ríos: Fuego Lento",
  eventAliases: ["Joaquina Ríos"],
  eventStartsAt: "2026-12-12T21:00:00-03:00",
  ticketTypeName: "Cancha general",
  paidPrice: 70400,
  officialPrice: 64000,
};
const nothing: DuplicateLookup = async () => ({ codeListedByOther: false, codeListedBySelf: false, nearImage: false });

beforeAll(() => {
  process.env.AI_MODE = "mock";
});

describe("analyzeImage", () => {
  it("reads the QR, fingerprints it and strips the image down to a clean JPEG", async () => {
    const s = await analyzeImage(await ticketPng("PT-0001-ABC"));
    expect(s.codePayload).toBe("PT-0001-ABC");
    expect(s.codeFingerprint).toBe(createHash("sha256").update("PT-0001-ABC").digest("hex"));
    expect(s.phash).toMatch(/^[0-9a-f]{16}$/);
    expect(s.cleanMime).toBe("image/jpeg");
    const meta = await sharp(s.clean).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(1600);
    expect(meta.exif).toBeUndefined();
  });
  it("reads the QR from a huge phone screenshot too", async () => {
    const s = await analyzeImage(await ticketPng("PT-HUGE", { width: 1290 }));
    expect(s.codePayload).toBe("PT-HUGE");
  });
  it("returns null when there is no QR", async () => {
    const s = await analyzeImage(await ticketWithoutCode());
    expect(s.codePayload).toBeNull();
    expect(s.codeFingerprint).toBeNull();
  });
  it("the same screenshot re-encoded is a near duplicate; a different ticket is not", async () => {
    const original = await ticketPng("PT-SAME");
    const recompressed = await sharp(original).resize({ width: 700 }).jpeg({ quality: 60 }).toBuffer();
    const a = await analyzeImage(original);
    const b = await analyzeImage(recompressed);
    expect(b.codeFingerprint).toBe(a.codeFingerprint);
    expect(isNearDuplicate(a.phash, b.phash)).toBe(true);
    const other = await analyzeImage(await ticketPng("PT-OTHER", { shade: 200 }));
    expect(hammingDistance(a.phash, other.phash)).toBeGreaterThan(0);
  });
  it("rejects files that are not images", async () => {
    await expect(analyzeImage(Buffer.from("%PDF-1.4 not an image"))).rejects.toThrow();
  });
});

describe("runVerification (mock vision)", () => {
  it("a clean ticket is approved", async () => {
    const r = await runVerification(await ticketPng("PT-OK-1"), declared, nothing);
    expect(r.aiMode).toBe("mock");
    expect(r.result.decision).toBe("aprobada");
    expect(r.durationMs).toBeLessThan(10_000);
  });
  it("a code someone else already listed is blocked", async () => {
    const lookup: DuplicateLookup = async (code) => ({ codeListedByOther: code === createHash("sha256").update("PT-DUP").digest("hex"), codeListedBySelf: false, nearImage: false });
    const r = await runVerification(await ticketPng("PT-DUP"), declared, lookup);
    expect(r.result.decision).toBe("rechazada");
    expect(r.result.reasons[0]).toMatch(/ya está publicada/);
  });
  it("edit signals go to manual review", async () => {
    const r = await runVerification(await ticketPng("PT-EDITADA-9"), declared, nothing);
    expect(r.result.decision).toBe("revision");
  });
  it("another event is rejected", async () => {
    const r = await runVerification(await ticketPng("PT-OTRO-EVENTO"), declared, nothing);
    expect(r.result.decision).toBe("rechazada");
  });
  it("not a ticket is rejected", async () => {
    const r = await runVerification(await ticketPng("NO-ENTRADA"), declared, nothing);
    expect(r.result.decision).toBe("rechazada");
  });
  it("no QR goes to manual review", async () => {
    const r = await runVerification(await ticketWithoutCode(), declared, nothing);
    expect(r.result.decision).toBe("revision");
  });
});
