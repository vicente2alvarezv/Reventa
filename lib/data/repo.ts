/**
 * Catalog repository. Events and ticket types come from the code catalog (lib/data/seed.ts,
 * mirrored to the database by supabase/seed.sql). Listings are the demo seed plus, when
 * Supabase is configured, the real ones users published (lib/data/db-catalog.ts).
 * Everything that depends on listings is tagged "listings": publishing, withdrawing or a
 * reviewer's approval refreshes it at once (updateTag), and it never goes stale for long.
 */
import { cacheLife, cacheTag } from "next/cache";
import { isSupabaseConfigured } from "@/lib/config";
import { dbEventSettings, dbListings, dbRatings, dbReviews, dbSellers, UUID } from "@/lib/data/db-catalog";
import { completedReissues, events, listings as seedListings, organizers, sellers as seedSellers } from "@/lib/data/seed";
import { reviews, sales } from "@/lib/data/seed-history";
import { sellerStats } from "@/lib/domain/reputation";
import { CATEGORY_GROUPS, groupBySlug, groupOf } from "@/lib/domain/categories";
import { normalize } from "@/lib/domain/search";
import type { EventItem, EventSummary, Listing, ListingView, Organizer, Review, SaleRecord, Seller, SellerStats } from "@/lib/domain/types";

/** Marks a cached function as depending on listings (seed + real). */
function listingsScope() {
  cacheTag("listings");
  if (isSupabaseConfigured()) cacheLife("minutes");
}

interface Market {
  listings: Listing[];
  sellers: Seller[];
  /** Real sellers' ratings, by user id. */
  ratings: Record<string, { avg: number; count: number }>;
  /** Organizer overrides (cap, resale on/off), by event id. */
  settings: Record<string, { capPct: number; resaleEnabled: boolean }>;
}

async function market(): Promise<Market> {
  "use cache";
  listingsScope();
  const real = await dbListings();
  const realSellers = await dbSellers([...new Set(real.map((l) => l.sellerId))]);
  // A real listing whose seller is not public yet (should not happen) is left out, never shown half-built.
  const shown = real.filter((l) => realSellers.some((s) => s.id === l.sellerId));
  const [ratings, settings] = await Promise.all([dbRatings(realSellers.map((s) => s.id)), dbEventSettings()]);
  return { listings: [...seedListings, ...shown], sellers: [...seedSellers, ...realSellers], ratings, settings };
}

function ratingFor(sellerId: string, m: Market) {
  const real = m.ratings[sellerId];
  if (real) return { avg: real.avg, count: real.count };
  const st = sellerStats(reviews.filter((r) => r.sellerId === sellerId), []);
  return { avg: st.ratingAvg, count: st.reviewCount };
}

function summarize(e: EventItem, m: Market): EventSummary {
  const active = m.listings.filter((l) => l.eventId === e.id);
  return {
    ...e,
    ...m.settings[e.id],
    listingCount: active.length,
    fromPrice: active.length ? Math.min(...active.map((l) => l.price)) : null,
  };
}

function view(l: Listing, m: Market): ListingView | null {
  const ev = events.find((e) => e.id === l.eventId);
  const ticketType = ev?.ticketTypes.find((t) => t.id === l.ticketTypeId);
  const seller = m.sellers.find((s) => s.id === l.sellerId);
  if (!ticketType || !seller) return null;
  return { ...l, ticketType, seller, sellerRating: ratingFor(l.sellerId, m) };
}

const byDate = (a: EventItem, b: EventItem) => a.startsAt.localeCompare(b.startsAt);

export async function getAllEvents(): Promise<EventSummary[]> {
  "use cache";
  listingsScope();
  const m = await market();
  return [...events].sort(byDate).map((e) => summarize(e, m));
}

export async function getTrendingEvents(): Promise<EventSummary[]> {
  "use cache";
  listingsScope();
  const m = await market();
  return [...events]
    .filter((e) => e.trending)
    .map((e) => summarize(e, m))
    .sort((a, b) => b.listingCount - a.listingCount || byDate(a, b));
}

export async function getEventBySlug(slug: string): Promise<EventSummary | null> {
  "use cache";
  listingsScope();
  const e = events.find((x) => x.slug === slug);
  if (!e) return null;
  const m = await market();
  return summarize(e, m);
}

export async function getEventSlugs(): Promise<string[]> {
  "use cache";
  return events.map((e) => e.slug);
}

export async function getOrganizer(id: string | null): Promise<Organizer | null> {
  "use cache";
  return organizers.find((o) => o.id === id) ?? null;
}

export async function getListingsForEvent(eventId: string): Promise<ListingView[]> {
  "use cache";
  listingsScope();
  if (!events.some((e) => e.id === eventId)) return [];
  const m = await market();
  return m.listings
    .filter((l) => l.eventId === eventId)
    .map((l) => view(l, m))
    .filter((v): v is ListingView => v !== null)
    .sort((a, b) => a.price - b.price);
}

export async function getListing(id: string): Promise<{ listing: ListingView; event: EventSummary } | null> {
  "use cache";
  listingsScope();
  const m = await market();
  const l = m.listings.find((x) => x.id === id);
  if (!l) return null;
  const ev = events.find((e) => e.id === l.eventId);
  const listing = view(l, m);
  if (!ev || !listing) return null;
  return { listing, event: summarize(ev, m) };
}

/** Pre-rendered checkout pages: the demo listings. Real ones render on first request. */
export async function getListingIds(): Promise<string[]> {
  "use cache";
  return seedListings.map((l) => l.id);
}

export async function searchEvents(query: string, city?: string): Promise<EventSummary[]> {
  "use cache";
  listingsScope();
  const m = await market();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  return [...events]
    .filter((e) => !city || normalize(e.city) === normalize(city))
    .filter((e) => {
      if (terms.length === 0) return true;
      const haystack = normalize(
        [e.name, e.headliner, e.venue, e.city, e.category, e.sub, groupOf(e.category).name, ...e.ticketTypes.map((t) => t.name)].join(" "),
      );
      return terms.every((t) => haystack.includes(t));
    })
    .sort(byDate)
    .map((e) => summarize(e, m));
}

export async function getCities(): Promise<string[]> {
  "use cache";
  const counts = new Map<string, number>();
  for (const e of events) counts.set(e.city, (counts.get(e.city) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).map(([c]) => c);
}

export async function getReissueCount(): Promise<number> {
  "use cache";
  return completedReissues;
}

export interface SellerProfile {
  seller: Seller;
  stats: SellerStats;
  reviews: Review[];
  sales: SaleRecord[];
  activeListings: { listing: ListingView; event: EventSummary }[];
}

/** Pre-rendered seller pages: the demo sellers. Real sellers render on first request. */
export async function getSellerIds(): Promise<string[]> {
  "use cache";
  return seedSellers.map((s) => s.id);
}

export async function getSellerProfile(id: string): Promise<SellerProfile | null> {
  "use cache";
  listingsScope();
  const m = await market();
  let seller = m.sellers.find((s) => s.id === id);
  // A real seller with nothing published right now still has a public page.
  if (!seller && UUID.test(id)) seller = (await dbSellers([id]))[0];
  if (!seller) return null;
  const r = UUID.test(id) ? await dbReviews(id) : reviews.filter((x) => x.sellerId === id);
  const s = sales.filter((x) => x.sellerId === id);
  const activeListings: { listing: ListingView; event: EventSummary }[] = [];
  for (const l of m.listings.filter((x) => x.sellerId === id)) {
    const ev = events.find((e) => e.id === l.eventId);
    const v = view(l, m);
    if (ev && v) activeListings.push({ listing: v, event: summarize(ev, m) });
  }
  activeListings.sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
  return { seller, stats: sellerStats(r, s), reviews: r, sales: s, activeListings };
}

export async function getRecentListings(limit = 12): Promise<{ listing: ListingView; event: EventSummary }[]> {
  "use cache";
  listingsScope();
  const m = await market();
  const recent = [...m.listings].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit);
  const out: { listing: ListingView; event: EventSummary }[] = [];
  for (const l of recent) {
    const ev = events.find((e) => e.id === l.eventId);
    const v = view(l, m);
    if (ev && v) out.push({ listing: v, event: summarize(ev, m) });
  }
  return out;
}

export interface CategorySummary {
  slug: string;
  name: string;
  blurb: string;
  eventCount: number;
  listingCount: number;
}

export async function getCategorySummaries(): Promise<CategorySummary[]> {
  "use cache";
  listingsScope();
  const m = await market();
  return CATEGORY_GROUPS.map((g) => {
    const evs = events.filter((e) => g.categories.includes(e.category));
    const ids = new Set(evs.map((e) => e.id));
    return {
      slug: g.slug,
      name: g.name,
      blurb: g.blurb,
      eventCount: evs.length,
      listingCount: m.listings.filter((l) => ids.has(l.eventId)).length,
    };
  });
}

export async function getCategoryEvents(slug: string): Promise<EventSummary[] | null> {
  "use cache";
  listingsScope();
  const g = groupBySlug(slug);
  if (!g) return null;
  const m = await market();
  return [...events].filter((e) => g.categories.includes(e.category)).sort(byDate).map((e) => summarize(e, m));
}
