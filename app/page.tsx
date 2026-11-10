import Link from "next/link";
import { EventPoster, EventRow, SearchForm } from "@/components/catalog";
import { GuaranteeSteps } from "@/components/trust";
import { getAllEvents, getCities, getReissueCount, getTrendingEvents } from "@/lib/data/repo";
import { monthKey } from "@/lib/format";
import type { EventSummary } from "@/lib/domain/types";

function groupByMonth(list: EventSummary[]) {
  const groups = new Map<string, EventSummary[]>();
  for (const e of list) {
    const k = monthKey(e.startsAt);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return [...groups.entries()];
}

export default async function Home() {
  const [trending, all, cities, reissues] = await Promise.all([
    getTrendingEvents(),
    getAllEvents(),
    getCities(),
    getReissueCount(),
  ]);

  return (
    <>
      <section className="noche">
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-14">
          <h1 className="display max-w-[14ch] text-[2.6rem] sm:text-6xl lg:text-[5.25rem]">
            Entradas de reventa sin miedo a quedar afuera
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg text-bruma">
            Pagas aquí y tu plata queda retenida. El vendedor recibe el pago recién después de que entras al evento.
          </p>
          <div className="mt-7 max-w-xl">
            <SearchForm />
          </div>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Buscar por ciudad">
            {cities.map((c) => (
              <li key={c}>
                <Link
                  href={`/buscar?ciudad=${encodeURIComponent(c)}`}
                  className="inline-flex min-h-10 items-center rounded-full border border-white/30 px-3.5 text-sm hover:border-white"
                >
                  {c}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-auto max-w-6xl pb-14 sm:px-6">
          <div className="flex items-baseline justify-between px-4 sm:px-0">
            <h2 className="display text-2xl sm:text-3xl">En tendencia</h2>
            <Link href="/buscar" className="text-sm font-semibold underline underline-offset-4">
              Ver todos
            </Link>
          </div>
          <ul className="carril mt-5 flex scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {trending.map((e) => (
              <li key={e.id} className="flex min-w-0">
                <EventPoster event={e} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="calma" aria-labelledby="como-funciona">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1fr_1.1fr] md:gap-16">
          <div>
            <h2 id="como-funciona" className="display text-[2rem] text-ultramar sm:text-4xl">
              Así te protegemos
            </h2>
            <p className="mt-4 max-w-[32rem] text-tinta-suave">
              En un grupo de WhatsApp alguien tiene que confiar primero. Aquí no: el pago queda retenido por una pasarela
              regulada y solo se libera cuando la entrada funciona.
            </p>
            <p className="mt-6 inline-flex items-baseline gap-3 rounded-control bg-blanco px-4 py-3">
              <span className="display-condensada text-3xl text-ultramar">{reissues.toLocaleString("es-CL")}</span>
              <span className="text-sm">entradas emitidas de nuevo a nombre de quien las compró</span>
            </p>
          </div>
          <div className="rounded-control bg-blanco p-5 sm:p-7">
            <GuaranteeSteps allied />
          </div>
        </div>
      </section>

      <section className="noche" aria-labelledby="proximas">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 id="proximas" className="display text-2xl sm:text-3xl">
            Próximas fechas
          </h2>
          {groupByMonth(all).map(([month, list]) => (
            <div key={month} className="mt-8">
              <h3 className="text-sm font-semibold text-bruma first-letter:uppercase">{month}</h3>
              <ul className="mt-1">
                {list.map((e) => (
                  <EventRow key={e.id} event={e} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
