import Link from "next/link";
import { ExploreMenu } from "@/components/explore-menu";
import { HeaderShell } from "@/components/home/header-shell";
import { getCategorySummaries } from "@/lib/data/repo";
import { BRAND, DEMO_MODE } from "@/lib/brand";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`display text-[1.6rem] tracking-[-0.02em] ${className}`} aria-label={BRAND.name}>
      {BRAND.name}
    </span>
  );
}

export async function SiteHeader() {
  const categories = await getCategorySummaries();
  return (
    <>
      {DEMO_MODE && (
        <p className="bg-celeste-fondo px-4 py-1.5 text-center text-xs font-semibold text-tinta">
          Versión de demostración: los eventos y las entradas son ficticios y no se cobra nada.
        </p>
      )}
      <HeaderShell>
        <div className="relative flex items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
          <div className="flex items-center gap-3 sm:gap-5">
            <Link href="/" className="rounded-sm" aria-label={`${BRAND.name}, ir al inicio`}>
              <Wordmark />
            </Link>
            <ExploreMenu categories={categories} />
          </div>
          <nav aria-label="Principal" className="flex items-center gap-2">
            <Link
              href="/buscar"
              aria-label="Buscar eventos"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-white/35 px-3 text-sm font-semibold hover:border-white sm:px-4"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.8" />
                <path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span className="hidden sm:inline">Buscar eventos</span>
            </Link>
            <Link
              href="/mi-perfil"
              aria-label="Mi perfil"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-blanco px-3 text-sm font-semibold text-ultramar hover:bg-celeste-fondo sm:px-4"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="5.5" r="3" stroke="currentColor" strokeWidth="1.8" />
                <path d="M2.5 14.5c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span className="hidden sm:inline">Mi perfil</span>
            </Link>
          </nav>
        </div>
      </HeaderShell>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="noche mt-auto">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-[1fr_auto] sm:px-6">
        <div className="max-w-md">
          <Wordmark />
          <p className="mt-3 text-sm text-bruma">
            Reventa de entradas entre personas, con el pago retenido hasta que la entrada es tuya. Hecho en Chile.
          </p>
        </div>
        <p className="self-end text-sm text-bruma">
          Términos, garantía y privacidad: borradores pendientes de revisión legal.
        </p>
      </div>
    </footer>
  );
}
