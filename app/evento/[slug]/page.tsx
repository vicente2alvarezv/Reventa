import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EventMeta, TicketStub } from "@/components/catalog";
import { DirectDealSteps, DirectDealWarning } from "@/components/direct-deal";
import { ExampleTag } from "@/components/example-tag";
import { ListingFilter } from "@/components/listing-filter";
import { ShareButton } from "@/components/mobile/share-button";
import { SecureBuy } from "@/components/secure-buy";
import { GuaranteeSteps, Seal } from "@/components/trust";
import { WaitlistBox } from "@/components/waitlist";
import { getEventBySlug, getEventSlugs, getListingsForEvent } from "@/lib/data/repo";
import { eventLabel } from "@/lib/domain/categories";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";
import { longDate, plural } from "@/lib/format";

export async function generateStaticParams() {
  const slugs = await getEventSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/evento/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) return {};
  const from = event.fromPrice ? priceBreakdown(event.fromPrice).total : null;
  const description = from
    ? `${plural(event.listingCount, "entrada verificada", "entradas verificadas")} desde ${formatCLP(from)} en total. ${event.venue}, ${longDate(event.startsAt)}.`
    : `${event.venue}, ${longDate(event.startsAt)}.`;
  return { title: event.name, description, openGraph: { title: event.name, description } };
}

export default async function EventPage({ params }: PageProps<"/evento/[slug]">) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) notFound();
  const listings = await getListingsForEvent(event.id);

  const options = event.ticketTypes
    .map((t) => ({ id: t.id, label: t.name, count: listings.filter((l) => l.ticketTypeId === t.id).length }))
    .filter((o) => o.count > 0);

  return (
    <div className="noche">
      {/* overflow-x-clip: the stamp's landing animation (scale 1.6) otherwise leaves a sideways scroll on narrow screens. */}
      <section className="mx-auto max-w-6xl overflow-x-clip px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
        <Link href="/" className="inline-flex min-h-10 max-md:min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          Volver al inicio
        </Link>
        <div className="relative mt-4">
          <p className="pr-24 text-sm font-semibold text-rosa sm:pr-0">
            {event.secureTest ? "Evento oficial · " : event.real ? "Reventa oficial · " : ""}
            {eventLabel(event)} en {event.city}
            {event.soldOut ? ", agotado en boletería" : ""}
          </p>
          {!event.real && (
            <p className="mt-2 flex max-w-[28rem] flex-wrap items-center gap-2 pr-24 text-sm text-bruma sm:pr-0">
              <ExampleTag /> Evento de ejemplo: no es real y sus entradas son de demostración.
            </p>
          )}
          <h1 className="display mt-2 max-w-[16ch] pr-24 text-[2.1rem] [overflow-wrap:anywhere] sm:pr-0 sm:text-6xl">
            {event.name}
          </h1>
          <div className="mt-4">
            <EventMeta event={event} />
          </div>
          <div className="mt-4 md:hidden">
            <ShareButton title={event.name} text={`Entradas para ${event.name} con pago protegido`} />
          </div>
          <Seal
            label={event.secureTest ? "Evento oficial" : event.directDeal ? "Reventa oficial" : event.allied ? "Reemisión oficial" : "Pago protegido"}
            className="absolute right-0 top-9 size-[5.5rem] text-rosa sm:right-4 sm:top-4 sm:size-36"
          />
        </div>

        <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {event.ticketTypes.map((t) => (
            <div key={t.id}>
              <dt className="inline text-bruma">Oficial {t.name}: </dt>
              <dd className="inline font-semibold">{formatCLP(t.officialPrice)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 sm:px-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-12">
        {event.secureTest ? (
          <section aria-labelledby="disponibles">
            <h2 id="disponibles" className="display mb-6 text-2xl">
              Compra segura
            </h2>
            <SecureBuy secure={priceBreakdown(Math.min(...event.ticketTypes.map((t) => t.officialPrice)))} counterKey="marejada" eventName={event.name.split(":")[0]} place="evento" className="max-w-md" />
          </section>
        ) : (
          <section aria-labelledby="disponibles">
            <h2 id="disponibles" className="display mb-4 text-2xl">
              {listings.length > 0 ? plural(listings.length, "entrada disponible", "entradas disponibles") : "Sin entradas por ahora"}
            </h2>
  
            {listings.length > 0 ? (
              <ListingFilter
                options={options}
                items={listings.map((l) => ({ typeId: l.ticketTypeId, node: <TicketStub listing={l} eventSlug={event.slug} eventName={event.name} regulated={event.regulated === "ley_19327"} example={!event.real} direct={!!event.directDeal} /> }))}
              />
            ) : (
              <div className="rounded-control border border-white/25 p-5">
                <p className="font-bold">Nadie ha publicado entradas para este evento todavía.</p>
                <p className="mt-1 text-bruma">Anótate y te avisamos apenas alguien publique una. También puedes volver a revisar más cerca de la fecha.</p>
                <div className="mt-4">
                  <WaitlistBox eventSlug={event.slug} eventName={event.name} startsAt={event.startsAt} empty />
                </div>
              </div>
            )}
            {listings.length > 0 && (
              <div className="mt-5">
                <WaitlistBox eventSlug={event.slug} eventName={event.name} startsAt={event.startsAt} empty={false} />
              </div>
            )}
          </section>
        )}

        <aside className="calma h-fit rounded-control p-5 sm:p-6 lg:sticky lg:top-6" aria-labelledby="garantia">
          <h2 id="garantia" className="display text-xl text-ultramar">
            {event.secureTest ? "Cómo te protegemos" : event.directDeal ? "Cómo se compra" : event.allied ? "Reemisión oficial" : "Pago protegido"}
          </h2>
          <p className="mt-2 text-sm text-tinta-suave">
            {event.secureTest
              ? "Evento oficial. Te conectamos con quien vende, tu plata queda retenida hasta que entras y, si la entrada no funciona, te devolvemos el 100%."
              : event.directDeal
              ? "Reventa autorizada por la organización. El pago es directo entre quien compra y quien vende, sin tarifa: Revent los conecta y deja registro de cada paso."
              : event.allied
                ? "Este evento trabaja con nosotros: la entrada se emite de nuevo a tu nombre y la anterior deja de servir."
                : "La productora de este evento no está asociada. Tu pago queda retenido hasta 24 horas después del evento."}
          </p>
          <div className="mt-5">{event.directDeal ? <DirectDealSteps /> : <GuaranteeSteps allied={event.allied} />}</div>
          {event.directDeal && (
            <div className="mt-4">
              <DirectDealWarning />
            </div>
          )}
          {(event.nominationRule !== "ninguna" || event.audienceValidation || event.regulated) && (
            <div className="mt-5 border-t border-linea pt-4 text-sm">
              <h3 className="font-bold">Reglas de la productora</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-tinta-suave">
                {event.nominationRule === "nombre" && <li>La entrada queda a tu nombre.</li>}
                {event.nominationRule === "nombre_rut" && <li>La entrada queda a tu nombre y RUT.</li>}
                {event.audienceValidation === "credencial_universitaria" && (
                  <li>Para comprar te pediremos tu credencial universitaria vigente.</li>
                )}
                {event.regulated === "ley_19327" ? (
                  <li>
                    Fútbol profesional: por la Ley 19.327 ninguna entrada se puede revender sobre el precio oficial. Aquí
                    nunca vas a ver una más cara.
                  </li>
                ) : (
                  event.capPct === 0 && <li>Solo se puede revender al precio pagado.</li>
                )}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
