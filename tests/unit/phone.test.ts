import { describe, expect, it } from "vitest";
import { formatChileanMobile, normalizeChileanMobile } from "@/lib/domain/phone";

describe("normalizeChileanMobile", () => {
  it.each([
    ["912345678", "+56912345678"],
    ["9 1234 5678", "+56912345678"],
    ["+56 9 1234 5678", "+56912345678"],
    ["+56 9 1234-5678", "+56912345678"],
    ["(+56) 9 1234 5678", "+56912345678"],
    ["56912345678", "+56912345678"],
  ])("accepts %s", (input, expected) => {
    expect(normalizeChileanMobile(input)).toBe(expected);
  });

  it.each(["", "12345678", "812345678", "+59912345678", "+5912345678", "+56 2 2123 4567", "9123456789", "nueve"])("rejects %s", (input) => {
    expect(normalizeChileanMobile(input)).toBeNull();
  });
});

describe("formatChileanMobile", () => {
  it("groups digits for display", () => {
    expect(formatChileanMobile("+56912345678")).toBe("+56 9 1234 5678");
  });
});
