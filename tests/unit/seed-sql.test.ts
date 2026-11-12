import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { seedUuid } from "@/lib/data/ids";
import { buildSeedSql } from "@/lib/data/seed-sql";

const FILE = "supabase/seed.sql";

describe("seedUuid", () => {
  it("is a stable RFC 4122 v5 UUID", () => {
    const a = seedUuid("ev-joaquina");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(seedUuid("ev-joaquina")).toBe(a);
    expect(seedUuid("ev-marea")).not.toBe(a);
  });
});

describe("supabase/seed.sql", () => {
  it("matches the code catalog (regenerate with UPDATE_SEED_SQL=1 pnpm test)", () => {
    const sql = buildSeedSql();
    if (process.env.UPDATE_SEED_SQL === "1" || !existsSync(FILE)) writeFileSync(FILE, sql);
    expect(readFileSync(FILE, "utf8").replace(/\r\n/g, "\n")).toBe(sql);
  });
});
