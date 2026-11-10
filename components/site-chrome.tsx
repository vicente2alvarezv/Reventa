import Link from "next/link";
import { HeaderShell } from "@/components/home/header-shell";
import { BRAND, DEMO_MODE } from "@/lib/brand";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`display text-[1.6rem] tracking-[-0.02em] ${className}`} aria-label={BRAND.name}>
      {BRAND.name}
    </span>
  );
}

export function SiteHeader() {
  return (
    <>
      {DEMO_MODE && (
        <p className="bg-amarillo px-4 py-1.5 text-center text-xs font-semibold text-tinta">
          Versión de demostración: los eventos y las entradas son ficticios y no se cobra nada.
        </p>
      )}
      <HeaderShell>
        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="rounded-sm" aria-label={`${BRAND.name}, ir al inicio`}>
            <Wordmark />
          </Link>
          <nav aria-label="Principal">
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/35 px-4 text-sm font-semibold hover:border-white"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.8" />
                <path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              Buscar eventos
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
