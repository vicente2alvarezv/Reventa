import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuaranteeSteps, SellerLine, VerifiedBadge } from "@/components/trust";
import { getListing, getListingIds } from "@/lib/data/repo";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";
import { longDate, timeOf } from "@/lib/format";

export const metadata: Metadata = { title: "Revisa tu compra", robots: { index: false } };

export async function generateStaticParams() {
  const ids = await getListingIds();
  return ids.map((listingId) => ({ listingId }));
}

/**
 * M1 preview of the calm register. Payment is wired in M3 (mock provider);
 * the button stays disabled until then.
 */
export default async function CheckoutPreview({ params }: PageProps<"/comprar/[listingId]">) {
  const { listingId } = await params;
  const data = await getListing(listingId);
  if (!data) notFound();
  const { listing, event } = data;
  const b = priceBreakdown(listing.price);

  return (
    <div className="calma">
      <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
        <Link href={`/evento/${event.slug}`} className="inline-flex min-h-10 items-center text-sm font-semibold text-ultramar underline underline-offset-4">
          Volver a {event.name}
        </Link>
        <h1 className="display mt-3 text-[2rem] text-ultramar">Revisa tu compra</h1>

        <section className="mt-6 rounded-control bg-blanco p-5" aria-label="Entrada">
          <p className="display-condensada text-2xl">{listing.ticketType.name}</p>
          <p className="text-sm text-tinta-suave">
            {event.name}
            <br />
            <span className="inline-block first-letter:uppercase">{longDate(event.startsAt)}</span>, {timeOf(event.startsAt)} h, {event.venue}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <VerifiedBadge />
          </div>
          <div className="mt-4 border-t border-linea pt-4">
            <SellerLine
              name={listing.seller.displayName}
              sales={listing.seller.completedSales}
              claims={listing.seller.claims}
              identityVerified={listing.seller.identityVerified}
            />
          </div>
        </section>

        <section className="mt-4 rounded-control bg-blanco p-5" aria-labelledby="detalle">
          <h2 id="detalle" className="sr-only">Detalle del precio</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-base">
            <dt>Entrada</dt>
            <dd className="text-right">{formatCLP(b.price)}</dd>
            <dt>Tarifa de servicio (incluye la garantía)</dt>
            <dd className="text-right">{formatCLP(b.fee)}</dd>
            <dt className="border-t border-linea pt-3 font-bold">Total a pagar</dt>
            <dd className="display-condensada border-t border-linea pt-2 text-right text-3xl text-ultramar">{formatCLP(b.total)}</dd>
          </dl>
          <p className="mt-3 text-sm text-tinta-suave">No hay otros cargos después.</p>
        </section>

        <section className="mt-4 rounded-control bg-blanco p-5" aria-labelledby="que-pasa">
          <h2 id="que-pasa" className="text-lg font-bold">Qué pasa con tu plata</h2>
          <div className="mt-4">
            <GuaranteeSteps allied={event.allied} />
          </div>
        </section>

        <div className="sticky bottom-0 -mx-4 mt-6 bg-hielo/95 px-4 pb-5 pt-3 backdrop-blur">
          <button
            type="button"
            disabled
            aria-describedby="pago-nota"
            className="h-14 w-full rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-60"
          >
            Pagar {formatCLP(b.total)}
          </button>
          <p id="pago-nota" className="mt-2 text-center text-sm text-tinta-suave">
            En esta demo todavía no se puede pagar.
          </p>
        </div>
      </div>
    </div>
  );
}
