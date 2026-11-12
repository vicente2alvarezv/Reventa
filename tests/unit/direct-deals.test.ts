import { describe, expect, it } from "vitest";
import { whatsappLink } from "@/lib/direct-deals";

describe("whatsappLink", () => {
  it("builds a wa.me link with only digits and an encoded first message", () => {
    expect(whatsappLink("+56912345678", "Hola, ¿me la regalas por Early?")).toBe(
      "https://wa.me/56912345678?text=Hola%2C%20%C2%BFme%20la%20regalas%20por%20Early%3F",
    );
  });
});
