"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/** Routes where the bar would compete with the page's own primary action. */
const HIDDEN_ON = ["/comprar"];

const ITEMS: { href: string; label: string; match: (p: string) => boolean; icon: ReactNode }[] = [
  {
    href: "/",
    label: "Inicio",
    match: (p) => p === "/" || p.startsWith("/evento"),
    icon: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />,
  },
  {
    href: "/buscar",
    label: "Buscar",
    match: (p) => p.startsWith("/buscar") || p.startsWith("/categoria"),
    icon: (
      <>
        <circle cx="11" cy="11" r="6.25" />
        <path d="m16 16 4 4" />
      </>
    ),
  },
  {
    href: "/vender",
    label: "Vender",
    match: (p) => p.startsWith("/vender"),
    icon: (
      <>
        <path d="M4 8.5a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 8.5v1.75a1.75 1.75 0 0 0 0 3.5v1.75a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 15.5v-1.75a1.75 1.75 0 0 0 0-3.5z" />
        <path d="M12 9.75v4.5M9.75 12h4.5" />
      </>
    ),
  },
  {
    href: "/mi-perfil",
    label: "Mi perfil",
    match: (p) => p.startsWith("/mi-perfil") || p.startsWith("/vendedor"),
    icon: (
      <>
        <circle cx="12" cy="8.5" r="3.75" />
        <path d="M5 20c1-3.75 3.75-5.5 7-5.5s6 1.75 7 5.5" />
      </>
    ),
  },
];

/**
 * App-style bottom navigation for phones only (hidden from md up, so the desktop
 * site is untouched). It sits in the thumb zone, respects the iPhone home
 * indicator, and steps aside while the keyboard is open or during checkout.
 */
export function MobileTabBar() {
  const pathname = usePathname() ?? "/";
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const isField = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.matches("input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select") || t.isContentEditable);
    const onIn = (e: FocusEvent) => isField(e.target) && setTyping(true);
    const onOut = (e: FocusEvent) => isField(e.target) && setTyping(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  if (HIDDEN_ON.some((p) => pathname.startsWith(p))) return null;

  return (
    <>
      {/* Reserves room under the footer so the bar never covers content. */}
      <div aria-hidden="true" className="noche h-[calc(4.25rem+env(safe-area-inset-bottom))] md:hidden" />
      <nav
        aria-label="Accesos rápidos"
        data-typing={typing}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/12 bg-ultramar/92 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-blanco shadow-[0_-10px_30px_rgb(10_12_60/0.28)] backdrop-blur-xl transition-transform duration-(--t-media) ease-(--ease-salida) data-[typing=true]:translate-y-full md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-4">
          {ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`tab-movil group relative flex h-[4.25rem] flex-col items-center justify-center gap-1 text-[0.75rem] font-semibold tracking-[0.01em] ${
                    active ? "text-blanco" : "text-white/72"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 h-[3px] w-8 rounded-b-full bg-rosa transition-opacity duration-(--t-rapida) ${active ? "opacity-100" : "opacity-0"}`}
                  />
                  <span
                    className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-(--t-rapida) ${
                      active ? "bg-white/14" : ""
                    }`}
                  >
                    <svg
                      aria-hidden="true"
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke={active ? "var(--rosa)" : "currentColor"}
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {item.icon}
                    </svg>
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
