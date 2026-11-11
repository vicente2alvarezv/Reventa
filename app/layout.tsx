import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { InAppBrowserNotice } from "@/components/mobile/in-app-notice";
import { MobileTabBar } from "@/components/mobile/tab-bar";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { BRAND } from "@/lib/brand";
import "./globals.css";

/** Single type family for display and body; contrast comes from weight. */
const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans.woff2",
  variable: "--font-jakarta",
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
  appleWebApp: { capable: true, title: BRAND.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#2b2399",
  width: "device-width",
  initialScale: 1,
  /* Lets the layout reach under the iPhone home indicator; fixed bars pad themselves with env(safe-area-inset-*). */
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CL" className={jakarta.variable}>
      <body className="min-h-dvh flex flex-col">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-blanco focus:px-4 focus:py-2 focus:text-tinta"
        >
          Saltar al contenido
        </a>
        <InAppBrowserNotice />
        <SiteHeader />
        <main id="contenido" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <MobileTabBar />
      </body>
    </html>
  );
}
