import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DirectDealCheckout, DirectDealSteps } from "@/components/direct-deal";
import { PayButton } from "@/components/pay-button";
import { SecureBuy } from "@/components/secure-buy";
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
 * Calm register checkout. In the demo the payment is simulated (PayButton);
 * the real provider is wired in M3.
 */
export default async function CheckoutPreview({ params }: PageProps<"/comprar/[listingId]">) {
  const { listingId } = await params;
  const data = await getListing(listingId);
  if (!data) notFound();
  const { listing, event } = data;
  const b = priceBreakdown(listing.price);

  // Willingness-to-pay test (Marejada): the secure purchase with the fee, nothing can be bought yet.
  if (event.secureTest) {
    return (
      <div className="calma">
        <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
          <Link href={`/evento/${event.slug}`} className="inline-flex min-h-10 max-md:min-h-11 items-center text-sm font-semibold text-ultramar underline underline-offset-4">
            Volver a {event.name}
          </Link>
          <h1 className="display mt-3 text-[2rem] text-ultramar">Compra segura</h1>
          <p className="mt-2 text-tinta-suave">
            {listing.ticketType.name} · <span className="inline-block first-letter:uppercase">{longDate(event.startsAt)}</span>, {timeOf(event.startsAt)} h, {event.venue}
          </p>
          <div className="mt-8">
            <SecureBuy secure={priceBreakdown(listing.price)} counterKey="marejada" eventName={event.name.split(":")[0]} place="compra" />
          </div>
        </div>
      </div>
    );
  }

  // Direct-deal events: no checkout (reserve → WhatsApp → ticket passed on → transfer).
  if (event.directDeal) {
    return (
      <div className="calma">
        <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
          <Link href={`/evento/${event.slug}`} className="inline-flex min-h-10 max-md:min-h-11 items-center text-sm font-semibold text-ultramar underline underline-offset-4">
            Volver a {event.name}
          </Link>
          <h1 className="display mt-3 text-[2rem] text-ultramar">Reserva tu entrada</h1>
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
              <SellerLine listing={listing} />
            </div>
            <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 border-t border-linea pt-4">
              <dt className="font-bold">Le pagas al vendedor</dt>
              <dd className="display-condensada text-right text-3xl text-ultramar">{formatCLP(listing.price)}</dd>
              <dt className="col-span-2 text-sm text-tinta-suave">Sin tarifa de Revent. Transferencia directa, cuando ya tengas la entrada a tu nombre.</dt>
            </dl>
          </section>
          <section className="mt-4 rounded-control bg-blanco p-5" aria-labelledby="como-gala">
            <h2 id="como-gala" className="text-lg font-bold">Cómo funciona en {event.name.split(":")[0]}</h2>
            <p className="mt-1 text-sm text-tinta-suave">Reventa oficial autorizada por la organización: el pago es directo entre ustedes, sin tarifa de Revent.</p>
            <div className="mt-4">
              <DirectDealSteps />
            </div>
          </section>
          <div className="mt-4">
            <DirectDealCheckout listingId={listing.id} price={listing.price} ticketType={listing.ticketType.name} eventName={event.name} sellerName={listing.seller.displayName} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="calma">
      <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
        <Link href={`/evento/${event.slug}`} className="inline-flex min-h-10 max-md:min-h-11 items-center text-sm font-semibold text-ultramar underline underline-offset-4">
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
            <SellerLine listing={listing} />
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

        <div className="sticky bottom-0 -mx-4 mt-6 bg-hielo/95 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <PayButton
            total={b.total}
            purchase={{
              listingId: listing.id,
              eventSlug: event.slug,
              eventName: event.name,
              ticketType: listing.ticketType.name,
              sellerName: listing.seller.displayName,
              price: listing.price,
            }}
          />
        </div>
      </div>
    </div>
  );
}
