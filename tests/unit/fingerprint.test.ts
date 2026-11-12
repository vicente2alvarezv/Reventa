import { describe, expect, it } from "vitest";
import { bitsToHex, dHashFromGray9x8, hammingDistance, isNearDuplicate, looksLikeRelisting, normalizeCodePayload } from "@/lib/domain/fingerprint";

describe("normalizeCodePayload", () => {
  it("drops invisible characters and outer whitespace but keeps case", () => {
    expect(normalizeCodePayload("﻿  PT-ABC123\r\n")).toBe("PT-ABC123");
    expect(normalizeCodePayload("abc")).not.toBe(normalizeCodePayload("ABC"));
  });
});

describe("hammingDistance", () => {
  it("counts differing bits", () => {
    expect(hammingDistance("0000000000000000", "0000000000000000")).toBe(0);
    expect(hammingDistance("0000000000000000", "ffffffffffffffff")).toBe(64);
    expect(hammingDistance("0000000000000001", "0000000000000003")).toBe(1);
  });
  it("rejects malformed hashes", () => {
    expect(() => hammingDistance("xyz", "0000000000000000")).toThrow(RangeError);
  });
  it("near duplicate threshold", () => {
    expect(isNearDuplicate("0000000000000000", "00000000000003ff")).toBe(true); // 10 bits
    expect(isNearDuplicate("0000000000000000", "00000000000007ff")).toBe(false); // 11 bits
  });
});

describe("looksLikeRelisting", () => {
  const listed = [{ codeFingerprint: "a".repeat(64), phash: "0000000000000000" }];
  it("two tickets with different readable codes are never duplicates, even with the same template", () => {
    expect(looksLikeRelisting({ codeFingerprint: "b".repeat(64), phash: "0000000000000000" }, listed)).toBe(false);
  });
  it("a near-identical image whose QR was cropped or blurred is a likely relisting", () => {
    expect(looksLikeRelisting({ codeFingerprint: null, phash: "0000000000000003" }, listed)).toBe(true);
  });
  it("a listed image without code is matched by a new one with code too", () => {
    expect(looksLikeRelisting({ codeFingerprint: "c".repeat(64), phash: "0000000000000001" }, [{ codeFingerprint: null, phash: "0000000000000000" }])).toBe(true);
  });
  it("a clearly different picture without code is fine", () => {
    expect(looksLikeRelisting({ codeFingerprint: null, phash: "ffffffffffffffff" }, listed)).toBe(false);
  });
});

describe("dHash", () => {
  const gradient = Array.from({ length: 72 }, (_, i) => 255 - (i % 9) * 20); // brighter on the left
  it("is stable for the same picture and robust to brightness", () => {
    const brighter = gradient.map((v) => Math.min(255, v + 10));
    expect(dHashFromGray9x8(gradient)).toBe("ffffffffffffffff");
    expect(dHashFromGray9x8(brighter)).toBe(dHashFromGray9x8(gradient));
  });
  it("differs for a mirrored picture", () => {
    const mirrored = Array.from({ length: 72 }, (_, i) => (i % 9) * 20);
    expect(hammingDistance(dHashFromGray9x8(gradient), dHashFromGray9x8(mirrored))).toBe(64);
  });
  it("bitsToHex packs row-major bits", () => {
    expect(bitsToHex([true, ...Array(63).fill(false)])).toBe("8000000000000000");
  });
});
