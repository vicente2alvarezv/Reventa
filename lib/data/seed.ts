/**
 * Demo seed data. All events, artists, organizers and people are fictional.
 * Venue names are used only as realistic locations.
 */
import { effectiveCap } from "@/lib/domain/pricing";
import type { EventItem, Listing, Organizer, Seller } from "@/lib/domain/types";

export const organizers: Organizer[] = [
  { id: "org-marea", name: "Marea Producciones", revenueShareOptIn: true },
  { id: "org-altavoz", name: "Altavoz Live", revenueShareOptIn: false },
  { id: "org-ceing", name: "Centro de Alumnos Ingeniería", revenueShareOptIn: false },
  { id: "org-sideral", name: "Fundación Sideral", revenueShareOptIn: false },
  { id: "org-bosque", name: "Bosque Sonoro SpA", revenueShareOptIn: true },
  { id: "org-broadway", name: "Noches Broadway", revenueShareOptIn: true },
  { id: "org-caae-uc", name: "CAAE UC", revenueShareOptIn: false },
];

/**
 * The one real event: official resale agreed with CAAE UC (12-nov-2026). Ticket types, caps and
 * nomination rules still to be confirmed with the organizer (PLAN §12): until then a single
 * "General" type at the published starting price and the default cap.
 */
export const GALA_SLUG = "gala-comercial-uc-2026";

type Seed = Omit<EventItem, "ticketTypes"> & {
  types: { id: string; name: string; officialPrice: number; nominated?: boolean }[];
};

const seedEvents: Seed[] = [
  {
    id: "ev-gala-uc-2026", slug: GALA_SLUG, name: "Gala Comercial UC: La última y nos vamos",
    category: "fiesta", sub: "Universitarias", venue: "Botánico Centro de Eventos", city: "Santiago",
    address: "Av. Diagonal Las Torres, Peñalolén",
    startsAt: "2026-11-20T22:00:00-03:00", endsAt: "2026-11-21T04:00:00-03:00",
    organizerId: "org-caae-uc", allied: false, real: true, directDeal: true,
    resaleEnabled: true, soldOut: false, trending: true, capPct: 10, nominationRule: "ninguna",
    description:
      "La Gala de Verano del CAAE: la última noche del año. Barra libre toda la noche, la mejor música y tu generación entera en el Botánico Centro de Eventos. Puertas a las 22:00, hasta las 4:00.",
    tags: ["Universitario", "Baile", "Fiesta"],
    sponsor: "Itaú",
    types: [{ id: "tt-gala-general", name: "General", officialPrice: 25500 }],
  },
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
    id: "ev-neon-uc", sub: "Universitarias", slug: "fiesta-neon-ingenieria", name: "Fiesta Neón Ingeniería",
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
    id: "ev-pewma", sub: "Electrónica", slug: "dj-pewma-subterra", name: "DJ Pewma toda la noche",
    headliner: "DJ Pewma", category: "electronica", venue: "Club Subterra, Bellavista", city: "Santiago",
    startsAt: "2026-12-05T23:59:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: true, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-pewma-early", name: "Early bird", officialPrice: 18000 }],
  },
  {
    id: "ev-sideral", sub: "Clásica y danza", slug: "orquesta-sideral-municipal", name: "Orquesta Sideral: Canciones del Sur",
    category: "clasica", venue: "Teatro Municipal de Santiago", city: "Santiago",
    startsAt: "2027-01-09T19:30:00-03:00", organizerId: "org-sideral", allied: true,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [
      { id: "tt-sid-platea", name: "Platea", officialPrice: 45000 },
      { id: "tt-sid-balcon", name: "Balcón", officialPrice: 25000 },
    ],
  },
  {
    id: "ev-standup", sub: "Humor", slug: "stand-up-sin-filtro", name: "Stand-up Sin Filtro",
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
    id: "ev-anonuevo", sub: "Fiestas", slug: "ano-nuevo-reggaeton-clasico", name: "Año Nuevo Reggaetón Clásico",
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

  // --- Catálogo ampliado (nov 2026) -------------------------------------
  // Conciertos
  {
    id: "ev-valdivia", slug: "antonia-valdivia-mar-de-fondo", name: "Antonia Valdivia: Mar de Fondo",
    headliner: "Antonia Valdivia", category: "concierto", venue: "Teatro Caupolicán", city: "Santiago",
    startsAt: "2026-12-04T21:00:00-03:00", organizerId: "org-altavoz", allied: true,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-av-cancha", name: "Cancha", officialPrice: 35000 }, { id: "tt-av-platea", name: "Platea", officialPrice: 45000 }],
  },
  {
    id: "ev-picaflores", slug: "los-picaflores-20-anos", name: "Los Picaflores: 20 años",
    category: "concierto", venue: "Movistar Arena", city: "Santiago",
    startsAt: "2027-01-30T21:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-pf-cancha", name: "Cancha", officialPrice: 48000 }, { id: "tt-pf-palta", name: "Platea alta", officialPrice: 32000 }],
  },
  {
    id: "ev-trueno", slug: "trueno-del-sur-monticello", name: "Trueno del Sur e invitados",
    headliner: "Trueno del Sur", category: "concierto", venue: "Gran Arena Monticello", city: "San Francisco de Mostazal",
    startsAt: "2026-12-19T21:30:00-03:00", organizerId: "org-altavoz", allied: true,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-ts-general", name: "General", officialPrice: 39000 }, { id: "tt-ts-pref", name: "Preferencial", officialPrice: 69000 }],
  },
  {
    id: "ev-jazz", slug: "noche-de-jazz-teatro-oriente", name: "Noche de Jazz en el Oriente",
    category: "concierto", sub: "Jazz", venue: "Teatro Oriente", city: "Santiago",
    startsAt: "2026-11-26T20:30:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-jz-platea", name: "Platea", officialPrice: 22000 }],
  },
  // Festivales
  {
    id: "ev-verano-urbano", slug: "verano-urbano-vina", name: "Verano Urbano Viña",
    category: "festival", venue: "Quinta Vergara", city: "Viña del Mar",
    startsAt: "2027-02-06T17:00:00-03:00", organizerId: "org-marea", allied: true,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 10, nominationRule: "nombre",
    types: [{ id: "tt-vu-general", name: "General", officialPrice: 55000, nominated: true }, { id: "tt-vu-vip", name: "VIP", officialPrice: 95000, nominated: true }],
  },
  {
    id: "ev-lluvia", slug: "festival-lluvia-sur-valdivia", name: "Festival Lluvia Sur",
    category: "festival", venue: "Parque Saval", city: "Valdivia",
    startsAt: "2027-01-23T15:00:00-03:00", organizerId: "org-bosque", allied: true,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "nombre",
    types: [{ id: "tt-ls-abono", name: "Abono 2 días", officialPrice: 79000, nominated: true }, { id: "tt-ls-dia", name: "Un día", officialPrice: 45000, nominated: true }],
  },
  {
    id: "ev-desierto", slug: "desierto-sonoro-antofagasta", name: "Desierto Sonoro",
    category: "festival", venue: "Balneario Municipal", city: "Antofagasta",
    startsAt: "2027-02-20T16:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-ds-general", name: "General", officialPrice: 38000 }],
  },
  // Discotecas y fiestas
  {
    id: "ev-bellavista", slug: "viernes-club-bellavista-220", name: "Viernes en Club Bellavista 220",
    category: "fiesta", sub: "Discotecas", venue: "Club Bellavista 220", city: "Santiago",
    startsAt: "2026-11-20T23:30:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-bv-general", name: "General", officialPrice: 12000 }],
  },
  {
    id: "ev-bunker", slug: "techno-bunker-noche-larga", name: "Techno Bunker: Noche Larga",
    category: "electronica", sub: "Electrónica", venue: "Galpón Recoleta", city: "Santiago",
    startsAt: "2026-11-27T23:59:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-tb-early", name: "Early", officialPrice: 15000 }, { id: "tt-tb-general", name: "General", officialPrice: 20000 }],
  },
  {
    id: "ev-mechona", slug: "fiesta-mechona-derecho", name: "Fiesta Mechona Derecho",
    category: "fiesta", sub: "Universitarias", venue: "Espacio Riesco", city: "Santiago",
    startsAt: "2027-03-13T22:30:00-03:00", organizerId: "org-ceing", allied: true,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 0, nominationRule: "nombre_rut",
    audienceValidation: "credencial_universitaria",
    types: [{ id: "tt-fm-preventa", name: "Preventa estudiantes", officialPrice: 14000, nominated: true }],
  },
  {
    id: "ev-blanca", slug: "fiesta-blanca-renaca", name: "Fiesta Blanca Reñaca",
    category: "fiesta", sub: "Fiestas", venue: "Club de Playa Reñaca", city: "Viña del Mar",
    startsAt: "2027-01-02T22:00:00-03:00", organizerId: "org-broadway", allied: true,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 10, nominationRule: "nombre",
    types: [{ id: "tt-fb-general", name: "General", officialPrice: 25000, nominated: true }, { id: "tt-fb-vip", name: "VIP", officialPrice: 45000, nominated: true }],
  },
  {
    id: "ev-perreo", slug: "perreo-sin-fin-providencia", name: "Perreo Sin Fin",
    category: "fiesta", sub: "Discotecas", venue: "Discoteca Neón Providencia", city: "Santiago",
    startsAt: "2026-12-12T23:30:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-ps-general", name: "General", officialPrice: 10000 }],
  },
  {
    id: "ev-gala", slug: "gala-comercial-de-primavera", name: "Gala Comercial de Primavera",
    category: "fiesta", sub: "Universitarias", venue: "CasaPiedra", city: "Santiago",
    startsAt: "2026-11-27T21:00:00-03:00", organizerId: "org-ceing", allied: true,
    resaleEnabled: true, soldOut: true, trending: false, capPct: 0, nominationRule: "nombre_rut",
    audienceValidation: "credencial_universitaria",
    types: [{ id: "tt-gc-individual", name: "Individual", officialPrice: 45000, nominated: true }, { id: "tt-gc-pareja", name: "Pareja", officialPrice: 85000, nominated: true }],
  },
  // Deportes
  {
    id: "ev-clasico", slug: "deportes-cordillera-vs-union-pacifico", name: "Deportes Cordillera vs. Unión Pacífico",
    category: "deporte", sub: "Fútbol", regulated: "ley_19327", venue: "Estadio Nacional", city: "Santiago",
    startsAt: "2026-11-29T18:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: true, trending: true, capPct: 0, nominationRule: "nombre_rut",
    types: [{ id: "tt-cl-galeria", name: "Galería Norte", officialPrice: 12000, nominated: true }, { id: "tt-cl-tribuna", name: "Tribuna Pacífico", officialPrice: 28000, nominated: true }],
  },
  {
    id: "ev-copa", slug: "final-copa-austral", name: "Final Copa Austral: Atlético Biobío vs. Deportes Cordillera",
    category: "deporte", sub: "Fútbol", regulated: "ley_19327", venue: "Estadio Ester Roa", city: "Concepción",
    startsAt: "2026-12-06T17:30:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: true, trending: false, capPct: 0, nominationRule: "nombre_rut",
    types: [{ id: "tt-ca-galeria", name: "Galería", officialPrice: 10000, nominated: true }, { id: "tt-ca-tribuna", name: "Tribuna", officialPrice: 25000, nominated: true }],
  },
  {
    id: "ev-tenis", slug: "leyendas-del-sur-tenis", name: "Leyendas del Sur: exhibición de tenis",
    category: "deporte", sub: "Tenis", venue: "Movistar Arena", city: "Santiago",
    startsAt: "2026-12-10T20:00:00-03:00", organizerId: "org-altavoz", allied: true,
    resaleEnabled: true, soldOut: false, trending: true, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-te-platea", name: "Platea", officialPrice: 38000 }, { id: "tt-te-vip", name: "Cancha VIP", officialPrice: 90000 }],
  },
  {
    id: "ev-basquet", slug: "final-liga-basquetbol-leones-halcones", name: "Final de básquetbol: Leones vs. Halcones",
    category: "deporte", sub: "Básquetbol", venue: "Arena Puerto Montt", city: "Puerto Montt",
    startsAt: "2027-01-17T19:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-bq-general", name: "General", officialPrice: 9000 }],
  },
  {
    id: "ev-rugby", slug: "rugby-universitario-toros-lobos", name: "Rugby universitario: Toros vs. Lobos",
    category: "deporte", sub: "Rugby", venue: "Estadio Santa Laura", city: "Santiago",
    startsAt: "2026-12-13T16:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-rg-general", name: "General", officialPrice: 8000 }],
  },
  {
    id: "ev-padel", slug: "padel-los-dominicos-fecha-final", name: "Pádel Los Dominicos: fecha final",
    category: "deporte", sub: "Pádel", venue: "Club de Pádel Los Dominicos", city: "Santiago",
    startsAt: "2026-12-12T10:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-pd-dia", name: "Entrada del día", officialPrice: 7000 }, { id: "tt-pd-abono", name: "Abono fin de semana", officialPrice: 15000 }],
  },
  {
    id: "ev-boxeo", slug: "noche-de-boxeo-caupolican", name: "Noche de boxeo en el Caupolicán",
    category: "deporte", sub: "Boxeo", venue: "Teatro Caupolicán", city: "Santiago",
    startsAt: "2027-01-16T20:00:00-03:00", organizerId: "org-altavoz", allied: true,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-bx-ring", name: "Ringside", officialPrice: 60000 }, { id: "tt-bx-general", name: "General", officialPrice: 18000 }],
  },
  // Teatro y humor
  {
    id: "ev-impro", slug: "impro-teatro-mori", name: "Impro en el Teatro Mori",
    category: "comedia", sub: "Humor", venue: "Teatro Mori Bellavista", city: "Santiago",
    startsAt: "2026-11-25T21:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-im-general", name: "General", officialPrice: 13000 }],
  },
  {
    id: "ev-cascanueces", slug: "ballet-el-cascanueces", name: "Ballet: El Cascanueces",
    category: "clasica", sub: "Clásica y danza", venue: "Teatro Municipal de Santiago", city: "Santiago",
    startsAt: "2026-12-20T19:00:00-03:00", organizerId: "org-sideral", allied: true,
    resaleEnabled: true, soldOut: true, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-cc-platea", name: "Platea", officialPrice: 48000 }, { id: "tt-cc-galeria", name: "Galería", officialPrice: 18000 }],
  },
  {
    id: "ev-pela", slug: "stand-up-la-pela-talca", name: "Stand-up: La Pelá en Talca",
    category: "comedia", sub: "Humor", venue: "Teatro Regional del Maule", city: "Talca",
    startsAt: "2027-01-08T21:00:00-03:00", organizerId: null, allied: false,
    resaleEnabled: true, soldOut: false, trending: false, capPct: 10, nominationRule: "ninguna",
    types: [{ id: "tt-lp-general", name: "General", officialPrice: 15000 }],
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
  { id: "s-flor", displayName: "Florencia D.", completedSales: 11, claims: 0, identityVerified: true, memberSince: "2026-02-14" },
  { id: "s-cris", displayName: "Cristóbal P.", completedSales: 4, claims: 0, identityVerified: true, memberSince: "2026-07-08" },
  { id: "s-josefa", displayName: "Josefa R.", completedSales: 19, claims: 0, identityVerified: true, memberSince: "2025-11-20" },
  { id: "s-maxi", displayName: "Maximiliano V.", completedSales: 2, claims: 0, identityVerified: false, memberSince: "2026-10-01" },
  { id: "s-amanda", displayName: "Amanda T.", completedSales: 7, claims: 0, identityVerified: true, memberSince: "2026-04-11" },
  { id: "s-bastian", displayName: "Bastián L.", completedSales: 15, claims: 1, identityVerified: true, memberSince: "2026-01-05" },
  { id: "s-trini", displayName: "Trinidad G.", completedSales: 9, claims: 0, identityVerified: true, memberSince: "2026-03-28" },
  { id: "s-felipe", displayName: "Felipe Q.", completedSales: 0, claims: 0, identityVerified: true, memberSince: "2026-11-03" },
  { id: "s-coni", displayName: "Constanza M.", completedSales: 22, claims: 0, identityVerified: true, memberSince: "2025-10-30" },
  { id: "s-renato", displayName: "Renato S.", completedSales: 6, claims: 0, identityVerified: true, memberSince: "2026-05-17" },
  { id: "s-emilia", displayName: "Emilia F.", completedSales: 3, claims: 0, identityVerified: true, memberSince: "2026-09-02" },
  { id: "s-gaspar", displayName: "Gaspar N.", completedSales: 12, claims: 0, identityVerified: true, memberSince: "2026-02-27" },
  { id: "s-rocio", displayName: "Rocío A.", completedSales: 1, claims: 0, identityVerified: false, memberSince: "2026-10-20" },
  { id: "s-lucas", displayName: "Lucas H.", completedSales: 8, claims: 0, identityVerified: true, memberSince: "2026-06-12" },
  { id: "s-paula", displayName: "Paula I.", completedSales: 30, claims: 1, identityVerified: true, memberSince: "2025-09-15" },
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


/* Generated listings for the expanded catalog (deterministic). ------------- */
function prng(seed: number) {
  let x = seed;
  return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
}

const handcrafted = new Set(rows.map((r) => r[1]));
const noListings = new Set(["ev-desierto"]); // shows the empty state
events
  // Real events never get invented listings: only what real sellers publish.
  .filter((e) => !e.real && !handcrafted.has(e.id) && !noListings.has(e.id))
  .forEach((e, ei) => {
    const rand = prng(7919 + ei * 104729);
    const count = e.trending ? 5 : e.soldOut ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const t = e.ticketTypes[i % e.ticketTypes.length];
      const seller = sellers[Math.floor(rand() * sellers.length)];
      const fixedPrice = e.regulated || e.capPct === 0;
      const paidPrice = fixedPrice ? t.officialPrice : Math.round((t.officialPrice * 1.12) / 100) * 100;
      const ratio = fixedPrice ? 0.85 + rand() * 0.15 : 0.82 + rand() * 0.35;
      const cap = effectiveCap(paidPrice, e.capPct, t.officialPrice, !!e.regulated);
      const price = Math.min(Math.round((t.officialPrice * ratio) / 500) * 500, cap);
      listings.push({
        id: `l-${e.id.slice(3)}-${i + 1}`,
        eventId: e.id,
        ticketTypeId: t.id,
        sellerId: seller.id,
        price,
        paidPrice,
        verification: "verificada",
        publishedAt: new Date(Date.UTC(2026, 10, 1 + ((ei + i) % 9), 12 + i, 0)).toISOString(),
      });
    }
  });

/** Platform-wide counter shown on trust surfaces. In production this is a COUNT over completed re-issues. */
export const completedReissues = 1284;
