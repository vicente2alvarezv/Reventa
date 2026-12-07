import Link from "next/link";
import { ExploreMenu } from "@/components/explore-menu";
import { HeaderShell } from "@/components/home/header-shell";
import { getCategorySummaries } from "@/lib/data/repo";
import { Logo } from "@/components/logo";
import { BRAND, DEMO_MODE } from "@/lib/brand";

export async function SiteHeader() {
  const categories = await getCategorySummaries();
  return (
    <>
      {DEMO_MODE && (
        <p className="bg-celeste-fondo px-4 py-1.5 text-center text-xs font-semibold text-tinta max-md:bg-metal-noche max-md:text-[0.75rem] max-md:text-white/72">
          Esta es una demostración: los eventos marcados «Ejemplo» no son reales y no se cobra dinero real.
        </p>
      )}
      {/* Phones only: the metal band behind the header pill at the top of the page. */}
      <div aria-hidden="true" className="banda-movil md:hidden" />
      <HeaderShell>
        <div className="relative flex items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
          <div className="flex items-center gap-3 sm:gap-5">
            <Link href="/" className="rounded-sm max-md:py-2.5" aria-label={`${BRAND.name}, ir al inicio`}>
              <Logo id="marca-cabecera" animated className="text-[1.2rem] sm:text-[1.45rem]" />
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
              <span className="hidden md:inline">Buscar eventos</span>
            </Link>
            <Link
              href="/mis-entradas"
              aria-label="Mis entradas"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-white/35 px-3 text-sm font-semibold hover:border-white max-md:hidden sm:px-4"
            >
              <svg aria-hidden="true" width="18" height="16" viewBox="0 0 18 16" fill="none">
                <path d="M1.5 4.5a1.5 1.5 0 0 1 1.5-1.5h12a1.5 1.5 0 0 1 1.5 1.5v1.75a1.75 1.75 0 0 0 0 3.5v1.75a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5V9.75a1.75 1.75 0 0 0 0-3.5V4.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="M11.5 3.5v9" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1.6 1.8" />
              </svg>
              <span className="hidden md:inline">Mis entradas</span>
            </Link>
            <Link
              href="/mi-perfil"
              aria-label="Mi perfil"
              className="cromo inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold text-ultramar max-md:hidden sm:px-4"
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="5.5" r="3" stroke="currentColor" strokeWidth="1.8" />
                <path d="M2.5 14.5c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span className="hidden md:inline">Mi perfil</span>
            </Link>
          </nav>
        </div>
      </HeaderShell>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="noche mt-auto max-md:pb-[var(--barra-movil)]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="quienes-somos">
          <Logo id="marca-pie" className="text-[1.3rem]" />
          <h2 id="quienes-somos" className="display mt-6 text-2xl">
            Quiénes somos
          </h2>
          <p className="mt-3 max-w-[36rem] text-bruma">
            En Chile se revenden cientos de miles de entradas al año por WhatsApp e Instagram, y casi siempre alguien tiene que confiar
            primero. Después de entrevistar a compradores, vendedores y productoras, creamos {BRAND.name}: un lugar donde el pago queda
            retenido hasta que la entrada funciona, el precio total se ve desde el principio y la productora sabe quién entra a su evento.
          </p>
        </section>
        <nav aria-label="Pie de página" className="grid content-start gap-2 text-sm">
          <Link href="/vender" className="font-semibold underline-offset-4 hover:underline max-md:py-3">Vender una entrada</Link>
          <Link href="/mis-entradas" className="font-semibold underline-offset-4 hover:underline max-md:py-3">Mis entradas</Link>
          <Link href="/mi-perfil" className="font-semibold underline-offset-4 hover:underline max-md:py-3">Mi perfil, billetera y ofertas</Link>
          <Link href="/buscar" className="font-semibold underline-offset-4 hover:underline max-md:py-3">Todos los eventos</Link>
          <Link href="/ayuda" className="font-semibold underline-offset-4 hover:underline max-md:py-3">Ayuda y preguntas frecuentes</Link>
          <Link href="/organizador" className="font-semibold underline-offset-4 hover:underline max-md:py-3">Para productoras</Link>
          <p className="mt-4 text-bruma">Términos, garantía y privacidad: borradores pendientes de revisión legal.</p>
        </nav>
      </div>
    </footer>
  );
}
