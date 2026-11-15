"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useUnreadCount } from "@/lib/notifications";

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
        <path d="M3.75 12.6V5.25a1.5 1.5 0 0 1 1.5-1.5h7.35a1.5 1.5 0 0 1 1.06.44l6.6 6.6a1.5 1.5 0 0 1 0 2.12l-7.35 7.35a1.5 1.5 0 0 1-2.12 0l-6.6-6.6a1.5 1.5 0 0 1-.44-1.06z" />
        <circle cx="8.25" cy="8.25" r="1.4" />
      </>
    ),
  },
  {
    href: "/mis-entradas",
    label: "Entradas",
    match: (p) => p.startsWith("/mis-entradas"),
    icon: (
      <>
        <path d="M3.5 8a1.5 1.5 0 0 1 1.5-1.5h14A1.5 1.5 0 0 1 20.5 8v2a2 2 0 0 0 0 4v2a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16v-2a2 2 0 0 0 0-4z" />
        <path d="M15 7v10" strokeDasharray="1.8 2" />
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
  const unread = useUnreadCount();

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
      <nav
        aria-label="Accesos rápidos"
        data-typing={typing}
        className="fixed inset-x-0 bottom-0 z-40 metal-quieto border-t border-white/15 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-blanco shadow-[0_-10px_30px_rgb(10_12_60/0.28)] backdrop-blur-xl transition-transform duration-(--t-media) ease-(--ease-salida) data-[typing=true]:translate-y-full md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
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
                    className={`grid h-8 w-[3.25rem] place-items-center rounded-full transition-colors duration-(--t-rapida) ${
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
                  {item.href === "/mi-perfil" && unread > 0 && (
                    <span className="absolute right-[calc(50%-1.4rem)] top-2.5 size-2.5 rounded-full bg-rosa ring-2 ring-[#1b1a6b]">
                      <span className="sr-only">, {unread === 1 ? "1 aviso nuevo" : `${unread} avisos nuevos`}</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
