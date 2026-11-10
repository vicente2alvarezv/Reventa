/**
 * Catalog repository. M1 serves the in-memory seed; M2 swaps in a Supabase
 * implementation behind the same functions.
 */
import { completedReissues, events, listings, organizers, sellers } from "@/lib/data/seed";
import { reviews, sales } from "@/lib/data/seed-history";
import { sellerStats } from "@/lib/domain/reputation";
import { CATEGORY_GROUPS, groupBySlug, groupOf } from "@/lib/domain/categories";
import { normalize } from "@/lib/domain/search";
import type { EventItem, EventSummary, ListingView, Organizer, Review, SaleRecord, Seller, SellerStats } from "@/lib/domain/types";

function ratingFor(sellerId: string) {
  const st = sellerStats(reviews.filter((r) => r.sellerId === sellerId), []);
  return { avg: st.ratingAvg, count: st.reviewCount };
}

function summarize(e: EventItem): EventSummary {
  const active = listings.filter((l) => l.eventId === e.id);
  return {
    ...e,
    listingCount: active.length,
    fromPrice: active.length ? Math.min(...active.map((l) => l.price)) : null,
  };
}

const byDate = (a: EventItem, b: EventItem) => a.startsAt.localeCompare(b.startsAt);

export async function getAllEvents(): Promise<EventSummary[]> {
  "use cache";
  return [...events].sort(byDate).map(summarize);
}

export async function getTrendingEvents(): Promise<EventSummary[]> {
  "use cache";
  return [...events]
    .filter((e) => e.trending)
    .map(summarize)
    .sort((a, b) => b.listingCount - a.listingCount || byDate(a, b));
}

export async function getEventBySlug(slug: string): Promise<EventSummary | null> {
  "use cache";
  const e = events.find((x) => x.slug === slug);
  return e ? summarize(e) : null;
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
  const ev = events.find((e) => e.id === eventId);
  if (!ev) return [];
  return listings
    .filter((l) => l.eventId === eventId)
    .map((l) => ({
      ...l,
      ticketType: ev.ticketTypes.find((t) => t.id === l.ticketTypeId)!,
      seller: sellers.find((s) => s.id === l.sellerId)!,
      sellerRating: ratingFor(l.sellerId),
    }))
    .sort((a, b) => a.price - b.price);
}

export async function getListing(id: string): Promise<{ listing: ListingView; event: EventSummary } | null> {
  "use cache";
  const l = listings.find((x) => x.id === id);
  if (!l) return null;
  const event = await getEventBySlug(events.find((e) => e.id === l.eventId)!.slug);
  const views = await getListingsForEvent(l.eventId);
  const listing = views.find((v) => v.id === id)!;
  return event ? { listing, event } : null;
}

export async function getListingIds(): Promise<string[]> {
  "use cache";
  return listings.map((l) => l.id);
}

export async function searchEvents(query: string, city?: string): Promise<EventSummary[]> {
  "use cache";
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
    .map(summarize);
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

export async function getSellerIds(): Promise<string[]> {
  "use cache";
  return sellers.map((s) => s.id);
}

export async function getSellerProfile(id: string): Promise<SellerProfile | null> {
  "use cache";
  const seller = sellers.find((s) => s.id === id);
  if (!seller) return null;
  const r = reviews.filter((x) => x.sellerId === id);
  const s = sales.filter((x) => x.sellerId === id);
  const activeListings = [];
  for (const l of listings.filter((x) => x.sellerId === id)) {
    const found = await getListing(l.id);
    if (found) activeListings.push(found);
  }
  activeListings.sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
  return { seller, stats: sellerStats(r, s), reviews: r, sales: s, activeListings };
}

export async function getRecentListings(limit = 12): Promise<{ listing: ListingView; event: EventSummary }[]> {
  "use cache";
  const recent = [...listings].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit);
  const out = [];
  for (const l of recent) {
    const found = await getListing(l.id);
    if (found) out.push(found);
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
  return CATEGORY_GROUPS.map((g) => {
    const evs = events.filter((e) => g.categories.includes(e.category));
    const ids = new Set(evs.map((e) => e.id));
    return {
      slug: g.slug,
      name: g.name,
      blurb: g.blurb,
      eventCount: evs.length,
      listingCount: listings.filter((l) => ids.has(l.eventId)).length,
    };
  });
}

export async function getCategoryEvents(slug: string): Promise<EventSummary[] | null> {
  "use cache";
  const g = groupBySlug(slug);
  if (!g) return null;
  return [...events].filter((e) => g.categories.includes(e.category)).sort(byDate).map(summarize);
}
