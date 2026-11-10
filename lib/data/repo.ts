/**
 * Catalog repository. M1 serves the in-memory seed; M2 swaps in a Supabase
 * implementation behind the same functions.
 */
import { completedReissues, events, listings, organizers, sellers } from "@/lib/data/seed";
import { normalize } from "@/lib/domain/search";
import type { EventItem, EventSummary, ListingView, Organizer } from "@/lib/domain/types";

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
        [e.name, e.headliner, e.venue, e.city, e.category, ...e.ticketTypes.map((t) => t.name)].join(" "),
      );
      return terms.every((t) => haystack.includes(t));
    })
    .sort(byDate)
    .map(summarize);
}

export async function getCities(): Promise<string[]> {
  "use cache";
  return [...new Set(events.map((e) => e.city))].sort((a, b) => a.localeCompare(b, "es"));
}

export async function getReissueCount(): Promise<number> {
  "use cache";
  return completedReissues;
}
