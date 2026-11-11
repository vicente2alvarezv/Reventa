"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Sticky header that turns into a floating pill once the page scrolls. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => el.setAttribute("data-scrolled", window.scrollY > 40 ? "true" : "false");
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
