import type { Metadata } from "next";
import Link from "next/link";
import { SellForm } from "@/components/sell-form";
import { isSupabaseConfigured } from "@/lib/config";
import { getAllEvents } from "@/lib/data/repo";

export const metadata: Metadata = { title: "Publicar una entrada" };

export default async function SellPage() {
  // With real accounts only real events can be published; the demo keeps the whole example catalog.
  const events = (await getAllEvents()).filter((e) => !isSupabaseConfigured() || e.real).map((e) => ({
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
          {events.length > 0 ? (
            <SellForm events={events} />
          ) : (
            // Real accounts and no real event open (a pure demo): say so instead of an empty form.
            <div className="rounded-control bg-blanco p-5 sm:p-6">
              <h2 className="display text-2xl text-ultramar">Por ahora no hay eventos abiertos para vender</h2>
              <p className="mt-2 text-tinta-suave">
                La reventa se abre evento por evento, cuando la productora la autoriza. Los eventos que ves en el sitio son de ejemplo.
              </p>
              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                <Link href="/#como-funciona" className="grid h-12 place-items-center rounded-control bg-ultramar font-bold text-blanco">
                  Ver cómo se vende
                </Link>
                <Link href="/buscar" className="grid h-12 place-items-center rounded-control border-2 border-ultramar font-bold text-ultramar">
                  Ver eventos
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
