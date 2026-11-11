"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Sticky header that turns into a floating pill once the page scrolls. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const phone = window.matchMedia("(max-width: 47.99rem)");
    const onScroll = () => {
      // Phones: keep the metal band until the page content fills the whole strip behind the
      // header, so the band never fades over an empty strip. Desktop: unchanged (40 px).
      const next = el.nextElementSibling;
      const scrolled = phone.matches && next ? next.getBoundingClientRect().top <= 0 : window.scrollY > 40;
      el.setAttribute("data-scrolled", scrolled ? "true" : "false");
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header ref={ref} className="barra metal-quieto sticky top-0 z-40 text-blanco data-[scrolled=true]:bg-none data-[scrolled=true]:bg-transparent">
      <div className="barra-interior mx-auto max-w-6xl transition-all duration-(--t-media) ease-(--ease-salida)">{children}</div>
    </header>
  );
}
