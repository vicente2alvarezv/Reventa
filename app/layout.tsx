import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { BRAND } from "@/lib/brand";
import "./globals.css";

const archivo = localFont({
  src: "./fonts/archivo.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

/** Archivo digits only, so prices in body text avoid Atkinson's slashed zero. */
const cifras = localFont({
  src: "./fonts/archivo.woff2",
  variable: "--font-cifras",
  weight: "100 900",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0030-0039" }],
});

const atkinson = localFont({
  src: "./fonts/atkinson.woff2",
  variable: "--font-atkinson",
  weight: "200 800",
  display: "swap",
});

/** Absolute base for OG/canonical URLs: explicit env, then Vercel's production domain, then localhost. */
function siteUrl(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${BRAND.name}: ${BRAND.tagline}`, template: `%s | ${BRAND.name}` },
  description:
    "Compra y vende entradas de conciertos, fiestas y festivales en Chile. Tu pago queda retenido hasta que la entrada está a tu nombre.",
  applicationName: BRAND.name,
};

export const viewport: Viewport = {
  themeColor: "#1a1f7a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CL" className={`${archivo.variable} ${cifras.variable} ${atkinson.variable}`}>
      <body className="min-h-dvh flex flex-col">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-blanco focus:px-4 focus:py-2 focus:text-tinta"
        >
          Saltar al contenido
        </a>
        <SiteHeader />
        <main id="contenido" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
