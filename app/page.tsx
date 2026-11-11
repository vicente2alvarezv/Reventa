import Link from "next/link";
import { EventRow, SearchForm } from "@/components/catalog";
import { FeaturedRotator, type FeaturedItem } from "@/components/home/featured";
import { HowItWorks } from "@/components/home/how-it-works";
import { MotionProvider } from "@/components/home/motion";
import { Splash } from "@/components/home/splash";
import { VideoHero, type HeroSlide } from "@/components/home/video-hero";
import { HeroTickets, ListingTicker, PosterTape } from "@/components/home/posters";
import { Seal } from "@/components/trust";
import { BRAND } from "@/lib/brand";
import { categoryIcons } from "@/lib/category-icons";
import { getAllEvents, getCategorySummaries, getCities, getRecentListings, getReissueCount, getTrendingEvents } from "@/lib/data/repo";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";
import type { EventSummary } from "@/lib/domain/types";
import { monthKey, shortDate } from "@/lib/format";

function groupByMonth(list: EventSummary[]) {
  const groups = new Map<string, EventSummary[]>();
  for (const e of list) {
    const k = monthKey(e.startsAt);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  return [...groups.entries()];
}

const HEADLINE = "Entradas de reventa sin miedo a quedar afuera";

/** Free stock clips (Mixkit License), hotlinked while this is a prototype. */
const mixkit = (id: number) => `https://assets.mixkit.co/videos/${id}/${id}-720.mp4`;

const HERO: HeroSlide[] = [
  { label: "Conciertos", title: "Vívelo desde adelante", cta: { text: "Ver conciertos", href: "/categoria/conciertos" }, video: mixkit(14088) },
  { label: "Discotecas y fiestas", title: "La noche empieza aquí", cta: { text: "Ver fiestas", href: "/categoria/discotecas-y-fiestas" }, video: mixkit(46893) },
  { label: "Vende tu entrada", title: "¿No puedes ir? Revéndela segura", cta: { text: "Publicar entrada", href: "/vender" }, video: mixkit(14116) },
];

export default async function Home() {
  const [trending, all, cities, reissues, recent, categories] = await Promise.all([
    getTrendingEvents(),
    getAllEvents(),
    getCities(),
    getReissueCount(),
    getRecentListings(),
    getCategorySummaries(),
  ]);
  const upcoming = all.slice(0, 12);

  const tape = [...trending, ...all.filter((e) => !e.trending && e.listingCount > 0)];
  const featured: FeaturedItem[] = trending.map((e) => ({
    slug: e.slug,
    name: e.name,
    where: `${e.venue}, ${shortDate(e.startsAt)}`,
    from: e.fromPrice ? formatCLP(priceBreakdown(e.fromPrice).total) : null,
    count: e.listingCount,
  }));

  return (
    <MotionProvider>
      <Splash />
      <h1 className="sr-only">{`${BRAND.name}: ${HEADLINE}`}</h1>
      <VideoHero slides={HERO} />

      <section className="noche">
        <div className="pb-4 pt-12 sm:pt-16" aria-labelledby="tendencia">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
            <h2 id="tendencia" className="display text-2xl sm:text-3xl">
              En tendencia
            </h2>
            <Link href="/buscar" className="text-sm font-semibold underline underline-offset-4">
              Ver todos
            </Link>
          </div>
          <div className="mt-5">
            <PosterTape events={tape} />
          </div>
          <div className="mt-8">
            <FeaturedRotator items={featured} />
          </div>
        </div>
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-8 px-4 pb-10 pt-8 sm:px-6 sm:pb-14 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h2 className="display max-w-[14ch] text-[2.35rem] sm:text-6xl lg:text-[5rem]" aria-label={HEADLINE}>
              {HEADLINE.split(" ").map((w, i) => (
                <span key={i} aria-hidden="true" className="palabra mr-[0.25em]" style={{ animationDelay: `${120 + i * 70}ms` }}>
                  {w}
                </span>
              ))}
            </h2>
            <p className="mt-5 max-w-[34rem] text-lg text-bruma">
              Pagas aquí y tu plata queda retenida. El vendedor recibe el pago recién después de que entras al evento.
            </p>
            <div className="mt-7 max-w-xl">
              <SearchForm />
            </div>
            <ul className="carril -mx-4 mt-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Buscar por ciudad">
              {cities.slice(0, 6).map((c) => (
                <li key={c}>
                  <Link
                    href={`/buscar?ciudad=${encodeURIComponent(c)}`}
                    className="inline-flex min-h-10 items-center whitespace-nowrap rounded-full border border-white/30 px-3.5 text-sm hover:border-white"
                  >
                    {c}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <HeroTickets items={recent} />
        </div>
      </section>

      <ListingTicker items={recent} />

      <section className="calma" aria-labelledby="categorias">
        <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 sm:pt-20">
          <h2 id="categorias" className="display text-[2rem] text-ultramar sm:text-5xl">
            Explora por categoría
          </h2>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {categories.map((c, i) => (
              <li key={c.slug}>
                <Link
                  href={`/categoria/${c.slug}`}
                  className={`group flex h-full min-h-[11rem] flex-col rounded-[18px] p-5 transition-transform duration-(--t-media) ease-(--ease-salida) hover:-translate-y-1 ${
                    i === 3 ? "bg-ultramar text-blanco" : "bg-blanco text-ultramar"
                  }`}
                >
                  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={categoryIcons[c.slug]} />
                  </svg>
                  <span className="display mt-auto pt-6 text-xl leading-none">{c.name}</span>
                  <span className={`mt-2 text-sm ${i === 3 ? "text-bruma" : "text-tinta-suave"}`}>
                    {c.eventCount} eventos, {c.listingCount} entradas
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="calma" aria-labelledby="como-funciona">
        <div className="mx-auto max-w-4xl px-4 pt-14 sm:px-6 sm:pt-20">
          <h2 id="como-funciona" className="display text-[2rem] text-ultramar sm:text-5xl">
            Cómo funciona
          </h2>
          <p className="mt-4 max-w-[36rem] text-tinta-suave">
            En un grupo de WhatsApp alguien tiene que confiar primero. Aquí no: el pago queda retenido por una pasarela
            regulada y solo se libera cuando la entrada funciona.{" "}
            <span className="font-semibold text-tinta">{reissues.toLocaleString("es-CL")} entradas ya se emitieron de nuevo a nombre de quien las compró.</span>
          </p>
          <div className="mt-8">
            <HowItWorks
              sellerNote="Publicar entradas llega en la próxima versión de esta demo."
              buyer={[
                { title: "Encuentra tu entrada", body: "Todas pasan por verificación antes de publicarse, y ves el precio total desde el primer momento.", visual: <PriceVisual /> },
                { title: "Pagas y tu plata queda retenida", body: "Pagas con tarjeta o Mercado Pago. El vendedor todavía no recibe nada.", visual: <LockVisual /> },
                { title: "La entrada queda a tu nombre", body: "En eventos aliados, la productora anula el código anterior y te emite uno nuevo. Nadie más tiene una copia que sirva.", visual: <Seal label="Reemisión oficial" className="size-36 text-ultramar" /> },
                { title: "Entras al evento", body: "Si algo falla en la puerta, lo reportas desde Mis entradas y te devolvemos el total.", visual: <QrVisual /> },
                { title: "Recién ahí se paga al vendedor", body: "Así nadie tiene que confiar primero: ni tú ni quien vende.", visual: <CheckVisual /> },
              ]}
              seller={[
                { title: "Sube tu entrada", body: "Una foto o el PDF que te llegó. Tus datos bancarios nunca los ve el comprador.", visual: <UploadVisual /> },
                { title: "La revisamos con IA", body: "Comprobamos el código, el evento y la fecha, y que no esté publicada dos veces. Tarda menos de 2 minutos.", visual: <Seal label="Entrada verificada" className="size-36 text-ultramar" /> },
                { title: "Elige tu precio", body: "Te sugerimos uno según el precio oficial y las otras entradas publicadas. Hay un tope para que nadie abuse.", visual: <PriceVisual label="Sugerido" /> },
                { title: "Cobras sin perseguir a nadie", body: "Cuando el comprador entra al evento, el pago llega solo a tu cuenta.", visual: <CheckVisual /> },
              ]}
            />
          </div>
        </div>
      </section>

      <section className="noche" aria-labelledby="proximas">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 id="proximas" className="display text-2xl sm:text-3xl">
            Próximas fechas
          </h2>
          {groupByMonth(upcoming).map(([month, list]) => (
            <div key={month} className="mt-8">
              <h3 className="text-sm font-semibold text-bruma first-letter:uppercase">{month}</h3>
              <ul className="mt-1">
                {list.map((e) => (
                  <EventRow key={e.id} event={e} />
                ))}
              </ul>
            </div>
          ))}
          <Link href="/buscar" className="mt-8 inline-grid h-12 place-items-center rounded-control bg-rosa px-5 font-bold text-ultramar">
            Ver las {all.length} fechas
          </Link>
        </div>
      </section>
    </MotionProvider>
  );
}

/* Step visuals (decorative) ------------------------------------------------ */

function PriceVisual({ label = "Total final" }: { label?: string }) {
  return (
    <div className="boleto w-56 -rotate-3 bg-blanco p-4 shadow-xl" style={{ ["--pie" as string]: "44px" }}>
      <p className="text-sm">Cancha general</p>
      <p className="display-condensada text-4xl">$70.400</p>
      <hr className="perforacion my-2" />
      <p className="text-sm font-bold">{label}</p>
    </div>
  );
}

function LockVisual() {
  return (
    <svg width="140" height="140" viewBox="0 0 140 140" fill="none">
      <rect x="22" y="58" width="96" height="70" rx="14" fill="currentColor" />
      <path d="M44 58V42a26 26 0 0 1 52 0v16" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
      <circle cx="70" cy="90" r="9" fill="#fff" />
      <path d="M70 96v12" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

function QrVisual() {
  const cells = [1,1,1,0,1,0,1,1,1, 1,0,1,0,0,1,1,0,1, 1,1,1,1,0,0,1,1,1, 0,0,1,0,1,1,0,1,0, 1,0,0,1,1,0,1,0,1, 0,1,1,0,0,1,0,1,1, 1,1,1,0,1,0,1,0,0, 1,0,1,1,0,1,0,1,1, 1,1,1,0,1,1,0,0,1];
  return (
    <svg width="140" height="140" viewBox="0 0 9 9" shapeRendering="crispEdges">
      {cells.map((c, i) => (c ? <rect key={i} x={i % 9} y={Math.floor(i / 9)} width="1" height="1" fill="currentColor" /> : null))}
    </svg>
  );
}

function CheckVisual() {
  return (
    <svg width="140" height="140" viewBox="0 0 140 140">
      <circle cx="70" cy="70" r="60" fill="currentColor" />
      <path d="m42 72 18 18 38-40" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function UploadVisual() {
  return (
    <svg width="140" height="140" viewBox="0 0 140 140" fill="none">
      <rect x="30" y="18" width="80" height="104" rx="10" stroke="currentColor" strokeWidth="8" />
      <path d="M70 92V48m0 0L52 66m18-18 18 18" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
