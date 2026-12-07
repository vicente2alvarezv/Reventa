import type { Metadata } from "next";
import { SellForm } from "@/components/sell-form";
import { isSupabaseConfigured } from "@/lib/config";
import { getAllEvents } from "@/lib/data/repo";

export const metadata: Metadata = { title: "Publicar una entrada" };

export default async function SellPage() {
  const all = await getAllEvents();
  const real = all.filter((e) => e.real);
  // With real accounts only real events can be published. With none open (the site as a pure demo),
  // anyone can try publishing on the example events: verified like a real one, never stored.
  const tryout = isSupabaseConfigured() && real.length === 0;
  const events = (isSupabaseConfigured() && !tryout ? real : all).map((e) => ({
    slug: e.slug,
    name: e.name,
    capPct: e.capPct,
    regulated: !!e.regulated,
    directDeal: !!e.directDeal,
    types: e.ticketTypes.map((t) => ({ id: t.id, name: t.name, officialPrice: t.officialPrice })),
  }));
  return (
    <div className="calma">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Publica tu entrada</h1>
        <p className="mt-3 text-tinta-suave">
          La verificamos antes de publicarla y cobras automáticamente cuando el comprador entra al evento. Nunca mostramos tus datos bancarios.
        </p>
        <div className="mt-8">
          <SellForm events={events} tryout={tryout} />
        </div>
      </div>
    </div>
  );
}
