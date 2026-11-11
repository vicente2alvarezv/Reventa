"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { categoryIcons as icons } from "@/lib/category-icons";

export interface MenuCategory {
  slug: string;
  name: string;
  blurb: string;
  eventCount: number;
  listingCount: number;
}


/** "Explorar" disclosure in the header: categories with live counts. */
export function ExploreMenu({ categories }: { categories: MenuCategory[] }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);

  // Close when the route changes (state adjusted during render, not in an effect).
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  // Phones: while the panel is open the page stays put, so a swipe scrolls the list
  // (down to "Ver todos los eventos") instead of the page behind it.
  useEffect(() => {
    if (!open || !window.matchMedia("(max-width: 47.99rem)").matches) return;
    // Only <html>: hiding <body> too would make it a scroll box and unstick the header.
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={root} className="static sm:relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/35 px-3.5 text-sm font-semibold hover:border-white aria-expanded:border-white aria-expanded:bg-white/10"
      >
        Explorar
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" className={`transition-transform duration-(--t-rapida) ${open ? "rotate-180" : ""}`}>
          <path d="m2.5 4.5 3.5 3.5 3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="entra absolute inset-x-3 top-full z-50 mt-2 max-md:inset-x-0 max-md:mt-3 rounded-[18px] bg-blanco p-3 max-md:max-h-[calc(100dvh-9.5rem-var(--barra-movil))] max-md:overflow-y-auto max-md:overscroll-contain text-tinta shadow-[0_20px_60px_rgb(10_12_60_/_0.35)] sm:inset-x-auto sm:left-0 sm:w-[34rem]"
      >
        <ul className="grid gap-1 sm:grid-cols-2">
          {categories.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/categoria/${c.slug}`}
                className="flex gap-3 rounded-control p-3 hover:bg-celeste-fondo"
              >
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-ultramar text-blanco">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={icons[c.slug]} />
                  </svg>
                </span>
                <span className="min-w-0">
                  <span className="block font-bold text-ultramar">{c.name}</span>
                  <span className="block text-sm text-tinta-suave">{c.blurb}</span>
                  <span className="mt-0.5 block text-xs font-semibold">
                    {c.eventCount} eventos, {c.listingCount} entradas
                  </span>
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link href="/buscar" className="flex h-full items-center gap-3 rounded-control p-3 hover:bg-celeste-fondo">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-rosa text-ultramar">
                <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
                  <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.8" />
                  <path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </span>
              <span className="font-bold text-ultramar">Ver todos los eventos</span>
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
}
