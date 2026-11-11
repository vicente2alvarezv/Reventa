"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Sticky header. Desktop: turns into a floating pill once the page scrolls.
 * Phones: always the pill; the metal band behind it at the top (.banda-movil) is part
 * of the page and scrolls away with it, and the pill fills with metal as it goes.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const band = el.previousElementSibling instanceof HTMLElement && el.previousElementSibling.classList.contains("banda-movil") ? el.previousElementSibling : null;

    const onScroll = () => {
      el.setAttribute("data-scrolled", window.scrollY > 40 ? "true" : "false");
      if (band && band.offsetHeight > 0) {
        // 0 while the band sits behind the pill, 1 once it has fully scrolled out.
        const out = Math.min(1, Math.max(0, -band.getBoundingClientRect().top / band.offsetHeight));
        el.style.setProperty("--pildora-metal", out.toFixed(3));
      }
    };
    // The band matches the header's height (it changes with font size and wrapping).
    const size = new ResizeObserver(() => root.style.setProperty("--alto-cabecera", `${el.offsetHeight}px`));
    size.observe(el);

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  return (
    <header ref={ref} className="barra metal-quieto sticky top-0 z-40 text-blanco data-[scrolled=true]:bg-none data-[scrolled=true]:bg-transparent">
      <div className="barra-interior mx-auto max-w-6xl transition-all duration-(--t-media) ease-(--ease-salida)">{children}</div>
    </header>
  );
}
