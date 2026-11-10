import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EventRow, SearchForm } from "@/components/catalog";
import { searchEvents } from "@/lib/data/repo";
import { plural } from "@/lib/format";

export const metadata: Metadata = { title: "Buscar eventos" };

async function Results({ searchParams }: { searchParams: PageProps<"/buscar">["searchParams"] }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const city = typeof sp.ciudad === "string" ? sp.ciudad.slice(0, 40) : undefined;
  const results = await searchEvents(q, city);

  const scope = [q && `“${q}”`, city && `en ${city}`].filter(Boolean).join(" ");
  return (
    <>
      <div className="max-w-xl">
        <SearchForm defaultValue={q} size="md" />
      </div>
      <p className="mt-6 text-bruma" aria-live="polite">
        {scope ? `${plural(results.length, "evento", "eventos")} para ${scope}` : `${plural(results.length, "evento", "eventos")} con reventa activa`}
        {city && (
          <>
            {" "}
            <Link href={q ? `/buscar?q=${encodeURIComponent(q)}` : "/buscar"} className="font-semibold text-blanco underline underline-offset-4">
              Quitar ciudad
            </Link>
          </>
        )}
      </p>
      {results.length > 0 ? (
        <ul className="mt-2">
          {results.map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
        </ul>
      ) : (
        <div className="mt-6 rounded-control border border-white/25 p-5">
          <p className="font-bold">No encontramos eventos con esa búsqueda.</p>
          <p className="mt-1 text-bruma">Prueba solo con el nombre del artista o del recinto, sin la fecha.</p>
        </div>
      )}
    </>
  );
}

export default function SearchPage(props: PageProps<"/buscar">) {
  return (
    <div className="noche min-h-[70dvh]">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="display text-[2.2rem] sm:text-5xl">Buscar eventos</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-bruma">Buscando…</p>}>
            <Results searchParams={props.searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
