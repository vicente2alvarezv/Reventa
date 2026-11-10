export type EventCategory = "festival" | "concierto" | "fiesta" | "electronica" | "comedia" | "clasica";

export interface Organizer {
  id: string;
  name: string;
  revenueShareOptIn: boolean;
}

export interface TicketType {
  id: string;
  eventId: string;
  name: string;
  officialPrice: number;
  nominated: boolean;
}

export interface EventItem {
  id: string;
  slug: string;
  name: string;
  /** Artist or headline act, if different from the event name. */
  headliner?: string;
  category: EventCategory;
  venue: string;
  city: string;
  /** ISO 8601 with Chile offset. */
  startsAt: string;
  organizerId: string | null;
  /** Allied events support official re-issue through the organizer/ticketing partner. */
  allied: boolean;
  resaleEnabled: boolean;
  soldOut: boolean;
  trending: boolean;
  capPct: number;
  nominationRule: "ninguna" | "nombre" | "nombre_rut";
  audienceValidation?: "credencial_universitaria";
  ticketTypes: TicketType[];
}

export interface Seller {
  id: string;
  displayName: string;
  completedSales: number;
  claims: number;
  identityVerified: boolean;
  memberSince: string; // ISO date
}

export type VerificationStatus = "verificada" | "verificando" | "revision";

export interface Listing {
  id: string;
  eventId: string;
  ticketTypeId: string;
  sellerId: string;
  price: number;
  paidPrice: number;
  sectorDetail?: string;
  verification: VerificationStatus;
  publishedAt: string; // ISO
}

export interface ListingView extends Listing {
  ticketType: TicketType;
  seller: Seller;
}

export interface EventSummary extends EventItem {
  listingCount: number;
  /** Lowest asking price among active listings, if any. */
  fromPrice: number | null;
}
