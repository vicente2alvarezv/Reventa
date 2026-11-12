import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TicketStub } from "@/components/catalog";
import { FairTag, GreenCheck, IdentityStatus, Stars } from "@/components/trust";
import { getSellerIds, getSellerProfile } from "@/lib/data/repo";
import { formatCLP } from "@/lib/domain/pricing";
import { formatRating } from "@/lib/domain/reputation";
import { memberSince, plural } from "@/lib/format";
import type { Review } from "@/lib/domain/types";

export async function generateStaticParams() {
  return (await getSellerIds()).map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/vendedor/[id]">): Promise<Metadata> {
  const { id } = await params;
  const p = await getSellerProfile(id);
  if (!p) return {};
  return { title: `${p.seller.displayName}, vendedor`, robots: { index: false } };
}

const monthName = (ym: string) => memberSince(`${ym}-15`);

export default async function SellerPage({ params }: PageProps<"/vendedor/[id]">) {
  const { id } = await params;
  const profile = await getSellerProfile(id);
  if (!profile) notFound();
  const { seller, stats, reviews, sales, activeListings } = profile;
  const visibleSales = sales.slice(0, 8);
  const hiddenSales = sales.slice(8);

  return (
    <>
      <section className="noche">
        <div className="mx-auto max-w-4xl px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
          <div className="flex items-center gap-4">
            <span aria-hidden="true" className="relative shrink-0">
              <span className="display grid size-16 place-items-center rounded-full bg-rosa text-3xl text-ultramar sm:size-20">
                {seller.displayName.slice(0, 1)}
              </span>
              {seller.identityVerified && (
                <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-ultramar p-0.5">
                  <GreenCheck size={22} bright />
                </span>
              )}
            </span>
            <div>
              <h1 className="display text-[2rem] sm:text-5xl">{seller.displayName}</h1>
              <p className="mt-1 text-bruma">Vende desde {memberSince(seller.memberSince)}</p>
              <IdentityStatus verified={seller.identityVerified} tone="dark" className="mt-1" />
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-control bg-white/15 sm:grid-cols-4">
            <Stat label={stats.reviewCount ? plural(stats.reviewCount, "reseña", "reseñas") : "Sin reseñas aún"}>
              {stats.ratingAvg !== null ? `${formatRating(stats.ratingAvg)} de 5` : "Nueva"}
            </Stat>
            <Stat label={seller.completedSales === 1 ? "venta completada" : "ventas completadas"}>{seller.completedSales}</Stat>
            <Stat label={seller.claims === 1 ? "reclamo, resuelto" : "reclamos"}>{seller.claims}</Stat>
            <Stat label="vendió al precio oficial o menos">
              {stats.fairShare !== null ? `${Math.round(stats.fairShare * 100)}%` : "Sin datos"}
            </Stat>
          </dl>
        </div>
      </section>

      <div className="calma">
        <div className="mx-auto grid max-w-4xl gap-12 px-4 py-12 sm:px-6">
          <section aria-labelledby="resenas">
            <h2 id="resenas" className="display text-2xl text-ultramar">
              Reseñas
            </h2>
            <p className="mt-2 text-sm text-tinta-suave">
              Solo pueden opinar quienes le compraron y recibieron su entrada.
            </p>
            {reviews.length === 0 ? (
              <p className="mt-5 rounded-control bg-blanco p-5">
                {seller.displayName} todavía no tiene reseñas. Igual, tu pago queda retenido hasta que entras al evento.
              </p>
            ) : (
              <div className="mt-5 grid gap-6 md:grid-cols-[14rem_1fr]">
                <div className="h-fit rounded-control bg-blanco p-5">
                  <p className="display-condensada text-5xl text-ultramar">{formatRating(stats.ratingAvg!)}</p>
                  <Stars value={stats.ratingAvg!} size={18} />
                  <ul className="mt-4 grid gap-1.5 text-sm" aria-label="Distribución de calificaciones">
                    {([5, 4, 3, 2, 1] as const).map((n) => (
                      <li key={n} className="grid grid-cols-[1.5rem_1fr_1.5rem] items-center gap-2">
                        <span>{n}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-celeste-fondo">
                          <span
                            className="block h-full bg-ultramar"
                            style={{ width: `${(stats.ratingCounts[n] / stats.reviewCount) * 100}%` }}
                          />
                        </span>
                        <span className="text-right text-tinta-suave">{stats.ratingCounts[n]}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="grid gap-3">
                  <ReviewList items={reviews.slice(0, 5)} />
                  {reviews.length > 5 && (
                    <details className="group">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center rounded-control bg-blanco px-5 font-semibold text-ultramar">
                        <span className="group-open:hidden">Ver las otras {reviews.length - 5} reseñas</span>
                        <span className="hidden group-open:inline">Ocultar</span>
                      </summary>
                      <div className="mt-3">
                        <ReviewList items={reviews.slice(5)} />
                      </div>
                    </details>
                  )}
                </div>
              </div>
            )}
          </section>

          <section aria-labelledby="ventas">
            <h2 id="ventas" className="display text-2xl text-ultramar">
              Ventas anteriores
            </h2>
            <p className="mt-2 text-sm text-tinta-suave">
              Mostramos el evento y el mes de cada venta. Nunca quién compró.
            </p>
            {sales.length === 0 ? (
              <p className="mt-5 rounded-control bg-blanco p-5">Esta es su primera venta en la plataforma.</p>
            ) : (
              <div className="mt-5 overflow-hidden rounded-control bg-blanco">
                <SalesList items={visibleSales} />
                {hiddenSales.length > 0 && (
                  <details className="group border-t border-linea">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center px-5 font-semibold text-ultramar">
                      <span className="group-open:hidden">Ver las otras {hiddenSales.length} ventas</span>
                      <span className="hidden group-open:inline">Ocultar</span>
                    </summary>
                    <SalesList items={hiddenSales} />
                  </details>
                )}
              </div>
            )}
          </section>
          {activeListings.length > 0 && (
            <section aria-labelledby="a-la-venta">
              <h2 id="a-la-venta" className="display text-2xl text-ultramar">
                A la venta ahora
              </h2>
              <ul className="mt-5 grid gap-4">
                {activeListings.map(({ listing, event }) => (
                  <li key={listing.id}>
                    <Link href={`/evento/${event.slug}`} className="mb-2 inline-block font-bold underline underline-offset-4 max-md:-mt-2.5 max-md:mb-0 max-md:py-2.5">
                      {event.name}
                    </Link>
                    <div className="rounded-boleto shadow-[0_0_0_1px_var(--linea)]">
                      <TicketStub listing={listing} eventSlug={event.slug} eventName={event.name} showSeller={false} regulated={event.regulated === "ley_19327"} example={!event.real} direct={!!event.directDeal} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

        </div>
      </div>
    </>
  );
}

function ReviewList({ items }: { items: Review[] }) {
  return (
    <ul className="grid gap-3">
      {items.map((r) => (
        <li key={r.id} className="rounded-control bg-blanco p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Stars value={r.rating} />
            <span className="text-sm text-tinta-suave first-letter:uppercase">{monthName(r.month)}</span>
          </div>
          {r.comment && <p className="mt-2">{r.comment}</p>}
          <p className="mt-2 text-sm text-tinta-suave">
            {r.buyerName}, compró para {r.eventName}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse bg-ultramar px-4 py-4">
      <dt className="text-sm text-bruma">{label}</dt>
      <dd className="display-condensada text-3xl">{children}</dd>
    </div>
  );
}

function SalesList({ items }: { items: { id: string; eventName: string; ticketType: string; city: string; month: string; price: number; officialPrice: number }[] }) {
  return (
    <ul className="divide-y divide-linea">
      {items.map((s) => (
        <li key={s.id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="min-w-0">
            <p className="font-bold leading-snug">{s.eventName}</p>
            <p className="text-sm text-tinta-suave">
              <span className="inline-block first-letter:uppercase">{monthName(s.month)}</span>, {s.ticketType}, {s.city}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <span className="display-condensada text-xl">{formatCLP(s.price)}</span>
            <FairTag price={s.price} official={s.officialPrice} />
          </div>
        </li>
      ))}
    </ul>
  );
}
