/**
 * Demo seed data. All events, artists, organizers and people are fictional.
 * Venue names are used only as realistic locations.
 */
import type { EventItem, Listing, Organizer, Seller } from "@/lib/domain/types";

export const organizers: Organizer[] = [
  { id: "org-marea", name: "Marea Producciones", revenueShareOptIn: true },
  { id: "org-altavoz", name: "Altavoz Live", revenueShareOptIn: false },
  { id: "org-ceing", name: "Centro de Alumnos Ingeniería", revenueShareOptIn: false },
  { id: "org-sideral", name: "Fundación Sideral", revenueShareOptIn: false },
  { id: "org-bosque", name: "Bosque Sonoro SpA", revenueShareOptIn: true },
  { id: "org-broadway", name: "Noches Broadway", revenueShareOptIn: true },
];

type Seed = Omit<EventItem, "ticketTypes"> & {
  types: { id: string; name: string; officialPrice: number; nominated?: boolean }[];
};

const seedEvents: Seed[] = [
  {
    id: "ev-marea", slug: "festival-marea-austral-2027", name: "Festival Marea Austral 2027",
    category: "festival", venue: "Parque O'Higgins", city: "Santiago",
    startsAt: "2027-03-20T13:00:00-03:00", organizerId: "org-marea", allied: true,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 10, nominationRule: "nombre",
    types: [
      { id: "tt-marea-abono", name: "Abono 2 días", officialPrice: 189000, nominated: true },
      { id: "tt-marea-sab", name: "Sábado", officialPrice: 109000, nominated: true },
      { id: "tt-marea-vip", name: "VIP 2 días", officialPrice: 259000, nominated: true },
    ],
  },
  {
    id: "ev-joaquina", slug: "joaquina-rios-fuego-lento", name: "Joaquina Ríos: Fuego Lento",
    headliner: "Joaquina Ríos", category: "concierto", venue: "Movistar Arena", city: "Santiago",
    startsAt: "2026-12-12T21:00:00-03:00", organizerId: "org-altavoz", allied: true,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 10, nominationRule: "ninguna",
    types: [
      { id: "tt-jr-cancha", name: "Cancha general", officialPrice: 64000 },
      { id: "tt-jr-pbaja", name: "Platea baja", officialPrice: 78000 },
      { id: "tt-jr-palta", name: "Platea alta", officialPrice: 42000 },
    ],
  },
  {
    id: "ev-condores", slug: "los-condores-de-neon-caupolican", name: "Los Cóndores de Neón",
    category: "concierto", venue: "Teatro Caupolicán", city: "Santiago",
    startsAt: "2026-11-28T21:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-cn-general", name: "General", officialPrice: 28000 }],
  },
  {
    id: "ev-neon-uc", slug: "fiesta-neon-ingenieria", name: "Fiesta Neón Ingeniería",
    category: "fiesta", venue: "Espacio Riesco", city: "Santiago",
    startsAt: "2026-11-21T22:30:00-03:00", organizerId: "org-ceing", allied: true,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 0, nominationRule: "nombre_rut",
    audienceValidation: "credencial_universitaria",
    types: [{ id: "tt-neon-preventa", name: "Preventa estudiantes", officialPrice: 15000, nominated: true }],
  },
  {
    id: "ev-cumbia", slug: "valparaiso-cumbia-fest", name: "Valparaíso Cumbia Fest",
    category: "festival", venue: "Muelle Barón", city: "Valparaíso",
    startsAt: "2027-01-16T16:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-cumbia-general", name: "General", officialPrice: 22000 }],
  },
  {
    id: "ev-pewma", slug: "dj-pewma-subterra", name: "DJ Pewma toda la noche",
    headliner: "DJ Pewma", category: "electronica", venue: "Club Subterra, Bellavista", city: "Santiago",
    startsAt: "2026-12-05T23:59:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: true, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-pewma-early", name: "Early bird", officialPrice: 18000 }],
  },
  {
    id: "ev-sideral", slug: "orquesta-sideral-municipal", name: "Orquesta Sideral: Canciones del Sur",
    category: "clasica", venue: "Teatro Municipal de Santiago", city: "Santiago",
    startsAt: "2027-01-09T19:30:00-03:00", organizerId: "org-sideral", allied: true,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [
      { id: "tt-sid-platea", name: "Platea", officialPrice: 45000 },
      { id: "tt-sid-balcon", name: "Balcón", officialPrice: 25000 },
    ],
  },
  {
    id: "ev-standup", slug: "stand-up-sin-filtro", name: "Stand-up Sin Filtro",
    category: "comedia", venue: "Teatro Nescafé de las Artes", city: "Santiago",
    startsAt: "2026-11-27T21:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-su-general", name: "General", officialPrice: 19900 }],
  },
  {
    id: "ev-bosque", slug: "festival-bosque-sonoro", name: "Festival Bosque Sonoro",
    category: "festival", venue: "Parque Philippi", city: "Puerto Varas",
    startsAt: "2027-02-13T14:00:00-03:00", organizerId: "org-bosque", allied: true,
    resaleEnabled: true, soldOut: false, trending: true, capPct: 10, nominationRule: "nombre",
    types: [{ id: "tt-bosque-abono", name: "Abono fin de semana", officialPrice: 95000, nominated: true }],
  },
  {
    id: "ev-kumbra", slug: "kumbra-teatro-biobio", name: "Kumbra en Concepción",
    headliner: "Kumbra", category: "concierto", venue: "Teatro Biobío", city: "Concepción",
    startsAt: "2026-12-18T21:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: true, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-kumbra-cancha", name: "Cancha", officialPrice: 26000 }],
  },
  {
    id: "ev-anonuevo", slug: "ano-nuevo-reggaeton-clasico", name: "Año Nuevo Reggaetón Clásico",
    category: "fiesta", venue: "Espacio Broadway", city: "Santiago",
    startsAt: "2026-12-31T23:00:00-03:00", organizerId: "org-broadway", allied: true,
    resaleEnabled: true, soldOut: false, trending: true, capPct: 10, nominationRule: "nombre",
    types: [
      { id: "tt-an-preventa", name: "Preventa", officialPrice: 35000, nominated: true },
      { id: "tt-an-vip", name: "VIP con barra", officialPrice: 60000, nominated: true },
    ],
  },
  {
    id: "ev-ferrada", slug: "hermanas-ferrada-club-chocolate", name: "Las Hermanas Ferrada",
    category: "concierto", venue: "Club Chocolate", city: "Santiago",
    startsAt: "2027-01-23T21:30:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-hf-general", name: "General", officialPrice: 16000 }],
  },
];

export const events: EventItem[] = seedEvents.map(({ types, ...e }) => ({
  ...e,
  ticketTypes: types.map((t) => ({ ...t, eventId: e.id, nominated: t.nominated ?? false })),
}));

export const sellers: Seller[] = [
  { id: "s-camila", displayName: "Camila R.", completedSales: 14, claims: 0, identityVerified: true, memberSince: "2026-03-02" },
  { id: "s-benja", displayName: "Benjamín T.", completedSales: 3, claims: 0, identityVerified: true, memberSince: "2026-08-19" },
  { id: "s-javiera", displayName: "Javiera M.", completedSales: 27, claims: 1, identityVerified: true, memberSince: "2025-12-10" },
  { id: "s-tomas", displayName: "Tomás A.", completedSales: 0, claims: 0, identityVerified: true, memberSince: "2026-11-01" },
  { id: "s-fran", displayName: "Francisca P.", completedSales: 8, claims: 0, identityVerified: true, memberSince: "2026-05-23" },
  { id: "s-diego", displayName: "Diego C.", completedSales: 1, claims: 0, identityVerified: false, memberSince: "2026-10-12" },
  { id: "s-antonia", displayName: "Antonia V.", completedSales: 5, claims: 0, identityVerified: true, memberSince: "2026-06-30" },
];

type L = [id: string, eventId: string, ticketTypeId: string, sellerId: string, price: number, paidPrice: number, sector?: string];

/** paidPrice includes the original ticketing service charge (~12%), so the cap can sit above face value. */
const rows: L[] = [
  ["l-01", "ev-marea", "tt-marea-abono", "s-javiera", 189000, 211700],
  ["l-02", "ev-marea", "tt-marea-abono", "s-camila", 205000, 211700],
  ["l-03", "ev-marea", "tt-marea-sab", "s-benja", 99000, 122100],
  ["l-04", "ev-marea", "tt-marea-vip", "s-fran", 279000, 290100],
  ["l-05", "ev-joaquina", "tt-jr-cancha", "s-camila", 64000, 71700],
  ["l-06", "ev-joaquina", "tt-jr-cancha", "s-tomas", 76000, 71700],
  ["l-07", "ev-joaquina", "tt-jr-cancha", "s-antonia", 58000, 71700],
  ["l-08", "ev-joaquina", "tt-jr-pbaja", "s-javiera", 84000, 87400, "Sector 112, fila K"],
  ["l-09", "ev-joaquina", "tt-jr-palta", "s-diego", 39000, 47000, "Sector 305"],
  ["l-10", "ev-condores", "tt-cn-general", "s-benja", 28000, 31400],
  ["l-11", "ev-condores", "tt-cn-general", "s-fran", 30000, 31400],
  ["l-12", "ev-neon-uc", "tt-neon-preventa", "s-antonia", 15000, 15000],
  ["l-13", "ev-neon-uc", "tt-neon-preventa", "s-tomas", 15000, 15000],
  ["l-14", "ev-cumbia", "tt-cumbia-general", "s-camila", 19000, 24600],
  ["l-15", "ev-pewma", "tt-pewma-early", "s-diego", 18000, 20200],
  ["l-16", "ev-pewma", "tt-pewma-early", "s-javiera", 21000, 20200],
  ["l-17", "ev-sideral", "tt-sid-platea", "s-fran", 45000, 50400, "Fila 9, asiento 14"],
  ["l-18", "ev-sideral", "tt-sid-balcon", "s-benja", 22000, 28000],
  ["l-19", "ev-standup", "tt-su-general", "s-tomas", 17000, 22300],
  ["l-20", "ev-bosque", "tt-bosque-abono", "s-javiera", 95000, 106400],
  ["l-21", "ev-bosque", "tt-bosque-abono", "s-antonia", 101000, 106400],
  ["l-22", "ev-kumbra", "tt-kumbra-cancha", "s-camila", 28000, 29100],
  ["l-23", "ev-anonuevo", "tt-an-preventa", "s-fran", 35000, 39200],
  ["l-24", "ev-anonuevo", "tt-an-vip", "s-javiera", 64000, 67200],
];

export const listings: Listing[] = rows.map(([id, eventId, ticketTypeId, sellerId, price, paidPrice, sectorDetail], i) => ({
  id, eventId, ticketTypeId, sellerId, price, paidPrice, sectorDetail,
  verification: "verificada",
  publishedAt: new Date(Date.UTC(2026, 10, 1 + (i % 9), 15, 0)).toISOString(),
}));

/** Platform-wide counter shown on trust surfaces. In production this is a COUNT over completed re-issues. */
export const completedReissues = 1284;
