/**
 * Demo sales history and reviews for seed sellers. Fictional.
 * Privacy rule (PLAN §2): public history shows event, ticket type and month only —
 * never the exact date or who bought it.
 */
import { sellers } from "@/lib/data/seed";
import type { Review, SaleRecord } from "@/lib/domain/types";

const pastEvents = [
  { name: "Festival Marea Austral 2026", type: "Abono 2 días", official: 175000, city: "Santiago" },
  { name: "Los Cóndores de Neón en Concepción", type: "General", official: 24000, city: "Concepción" },
  { name: "Fiesta Neón Ingeniería (otoño)", type: "Preventa estudiantes", official: 14000, city: "Santiago" },
  { name: "Joaquina Ríos: Gira Norte", type: "Cancha general", official: 58000, city: "Antofagasta" },
  { name: "Noche Electrónica Subterra", type: "Early bird", official: 16000, city: "Santiago" },
  { name: "Valparaíso Cumbia Fest 2026", type: "General", official: 20000, city: "Valparaíso" },
  { name: "Stand-up Sin Filtro (invierno)", type: "General", official: 18900, city: "Santiago" },
  { name: "Orquesta Sideral: Bandas Sonoras", type: "Platea", official: 42000, city: "Santiago" },
  { name: "Kumbra en Teatro Caupolicán", type: "Cancha", official: 25000, city: "Santiago" },
  { name: "Fiesta Dieciochera Broadway", type: "Preventa", official: 30000, city: "Santiago" },
];

const buyers = ["Martina S.", "Ignacio F.", "Sofía L.", "Matías G.", "Valentina C.", "Joaquín E.", "Isidora N.", "Vicente O.", "Catalina H.", "Agustín B."];

const goodComments = [
  "Todo impecable, me llegó la entrada a mi nombre al tiro.",
  "Muy buena onda y rápida para responder.",
  "Entré sin ningún problema. Recomendada.",
  "Precio justo y todo claro desde el principio.",
  "Primera vez que compro en reventa y fue súper tranquilo.",
  "Respondió todas mis dudas sobre el sector.",
  "",
];

/** Small deterministic PRNG so the demo looks the same on every build. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const sales: SaleRecord[] = [];
const reviews: Review[] = [];

sellers.forEach((seller, si) => {
  const rand = rng(97 + si * 31);
  const since = new Date(seller.memberSince + "T12:00:00-03:00");
  const end = new Date("2026-11-05T12:00:00-03:00");
  for (let i = 0; i < seller.completedSales; i++) {
    const ev = pastEvents[Math.floor(rand() * pastEvents.length)];
    const t = since.getTime() + rand() * (end.getTime() - since.getTime());
    const month = new Date(t).toISOString().slice(0, 7); // YYYY-MM
    const ratio = 0.8 + rand() * 0.35; // 80%–115% of official
    const price = Math.round((ev.official * ratio) / 500) * 500;
    const id = `${seller.id}-sale-${i}`;
    sales.push({ id, sellerId: seller.id, eventName: ev.name, ticketType: ev.type, city: ev.city, month, price, officialPrice: ev.official });

    const hasClaim = i < seller.claims;
    if (hasClaim || rand() < 0.7) {
      reviews.push({
        id: `${id}-r`,
        sellerId: seller.id,
        saleId: id,
        buyerName: buyers[Math.floor(rand() * buyers.length)],
        rating: hasClaim ? 3 : rand() < 0.85 ? 5 : 4,
        comment: hasClaim
          ? "El código no funcionaba en la puerta. Soporte lo resolvió en 10 minutos con una entrada reemitida, pero fue un susto."
          : goodComments[Math.floor(rand() * goodComments.length)],
        eventName: ev.name,
        month,
      });
    }
  }
});

sales.sort((a, b) => b.month.localeCompare(a.month));
reviews.sort((a, b) => b.month.localeCompare(a.month));

export { reviews, sales };
