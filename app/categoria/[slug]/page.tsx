import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventRow } from "@/components/catalog";
import { Poster, inkFor } from "@/components/home/posters";
import { ListingFilter } from "@/components/listing-filter";
import { getCategoryEvents, getCategorySummaries } from "@/lib/data/repo";
import { CATEGORY_GROUPS, eventLabel, groupBySlug } from "@/lib/domain/categories";
import { plural } from "@/lib/format";

export async function generateStaticParams() {
  return CATEGORY_GROUPS.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const g = groupBySlug(slug);
  return g ? { title: `${g.name} con reventa segura`, description: g.blurb } : {};
}

export default async function CategoryPage({ params }: PageProps<"/categoria/[slug]">) {
  const { slug } = await params;
  const group = groupBySlug(slug);
  const list = await getCategoryEvents(slug);
  if (!group || !list) notFound();
  const summaries = await getCategorySummaries();
  const withTickets = list.filter((e) => e.listingCount > 0);

  const subs = [...new Set(list.map((e) => eventLabel(e)))];
  const options = subs.length > 1 ? subs.map((s) => ({ id: s, label: s, count: list.filter((e) => eventLabel(e) === s).length })) : [];

  return (
    <div className="noche">
      <section className="mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:pt-12">
        <nav aria-label="Categorías" className="carril -mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {summaries.map((c) => (
            <Link
              key={c.slug}
              href={`/categoria/${c.slug}`}
              aria-current={c.slug === slug ? "page" : undefined}
              className={`inline-flex min-h-10 max-md:min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold ${
                c.slug === slug ? "border-blanco bg-blanco text-ultramar" : "border-white/35 hover:border-white"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
        <h1 className="display mt-8 text-[2.4rem] sm:text-6xl">{group.name}</h1>
        <p className="mt-3 max-w-[40rem] text-lg text-bruma">
          {group.blurb} {plural(list.length, "evento", "eventos")} y{" "}
          {plural(list.reduce((n, e) => n + e.listingCount, 0), "entrada verificada", "entradas verificadas")}.
        </p>
        {slug === "deportes" && (
          <p className="mt-4 max-w-[40rem] rounded-control border border-white/25 p-4 text-sm">
            En fútbol profesional, la Ley 19.327 prohíbe revender sobre el precio oficial. Por eso esas entradas aquí nunca cuestan más
            que en boletería, y se emiten de nuevo a tu nombre y RUT.
          </p>
        )}
      </section>

      {withTickets.length > 0 && (
        <section aria-labelledby="destacados" className="pb-10">
          <h2 id="destacados" className="sr-only">
            Con entradas disponibles
          </h2>
          <ul className="carril flex scroll-px-4 gap-4 overflow-x-auto px-4 pb-3 sm:px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))]">
            {withTickets.map((e, i) => (
              <li key={e.id}>
                <Poster event={e} ink={inkFor(i)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="todas" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <h2 id="todas" className="display mb-4 text-2xl">
          Todas las fechas
        </h2>
        <ListingFilter
          options={options}
          items={list.map((e) => ({
            typeId: eventLabel(e),
            node: (
              <ul>
                <EventRow event={e} />
              </ul>
            ),
          }))}
          gap="none"
        />
      </section>
    </div>
  );
}
