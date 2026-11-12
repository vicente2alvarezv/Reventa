/**
 * Builds supabase/seed.sql from the code catalog (lib/data/seed.ts), so the database knows the
 * same events and ticket types the site shows. Only the catalog goes to the database: demo
 * sellers, listings and reviews stay in code and are never mixed with real users.
 *
 * Regenerate with: UPDATE_SEED_SQL=1 pnpm test  (tests/unit/seed-sql.test.ts fails if it drifts)
 */
import { seedUuid } from "@/lib/data/ids";
import { events, organizers } from "@/lib/data/seed";

const q = (v: string | null | undefined) => (v === null || v === undefined ? "null" : `'${v.replace(/'/g, "''")}'`);
const b = (v: boolean) => (v ? "true" : "false");

export function buildSeedSql(): string {
  const lines: string[] = [
    "-- Generated from lib/data/seed.ts by lib/data/seed-sql.ts. Do not edit by hand.",
    "-- Catalog only (organizers, events, ticket types). Idempotent: safe to run again.",
    "",
    "insert into public.organizers (id, name, revenue_share_opt_in) values",
    organizers.map((o) => `  (${q(seedUuid(o.id))}, ${q(o.name)}, ${b(o.revenueShareOptIn)})`).join(",\n"),
    "on conflict (id) do update set name = excluded.name, revenue_share_opt_in = excluded.revenue_share_opt_in;",
    "",
    "insert into public.events (id, slug, name, headliner, category, sub, regulated, venue, city, starts_at, organizer_id, allied, resale_enabled, sold_out, trending, cap_pct, nomination_rule, audience_validation, direct_deal) values",
    events
      .map(
        (e) =>
          `  (${q(seedUuid(e.id))}, ${q(e.slug)}, ${q(e.name)}, ${q(e.headliner)}, ${q(e.category)}, ${q(e.sub)}, ${q(e.regulated)}, ${q(e.venue)}, ${q(e.city)}, ${q(e.startsAt)}, ${
            e.organizerId ? q(seedUuid(e.organizerId)) : "null"
          }, ${b(e.allied)}, ${b(e.resaleEnabled)}, ${b(e.soldOut)}, ${b(e.trending)}, ${e.capPct}, ${q(e.nominationRule)}, ${q(e.audienceValidation)}, ${b(!!e.directDeal)})`,
      )
      .join(",\n"),
    "on conflict (id) do update set slug = excluded.slug, name = excluded.name, headliner = excluded.headliner, category = excluded.category, sub = excluded.sub, regulated = excluded.regulated, venue = excluded.venue, city = excluded.city, starts_at = excluded.starts_at, organizer_id = excluded.organizer_id, allied = excluded.allied, resale_enabled = excluded.resale_enabled, sold_out = excluded.sold_out, trending = excluded.trending, cap_pct = excluded.cap_pct, nomination_rule = excluded.nomination_rule, audience_validation = excluded.audience_validation, direct_deal = excluded.direct_deal;",
    "",
    "insert into public.ticket_types (id, event_id, name, official_price, nominated) values",
    events
      .flatMap((e) => e.ticketTypes.map((t) => `  (${q(seedUuid(t.id))}, ${q(seedUuid(e.id))}, ${q(t.name)}, ${t.officialPrice}, ${b(t.nominated)})`))
      .join(",\n"),
    "on conflict (id) do update set name = excluded.name, official_price = excluded.official_price, nominated = excluded.nominated;",
    "",
  ];
  return lines.join("\n");
}
