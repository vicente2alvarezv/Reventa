"use client";

import { useState, type ReactNode } from "react";

interface Option {
  id: string;
  label: string;
  count: number;
}

/** Filters server-rendered ticket stubs by ticket type without a round trip. */
export function ListingFilter({
  options,
  items,
  gap = "normal",
}: {
  options: Option[];
  items: { typeId: string; node: ReactNode }[];
  gap?: "normal" | "none";
}) {
  const [active, setActive] = useState<string | null>(null);
  const visible = active ? items.filter((i) => i.typeId === active) : items;

  return (
    <div>
      {options.length > 1 && (
        <div role="group" aria-label="Filtrar por tipo de entrada" className="carril -mx-4 flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <FilterChip pressed={active === null} onClick={() => setActive(null)}>
            Todas ({items.length})
          </FilterChip>
          {options.map((o) => (
            <FilterChip key={o.id} pressed={active === o.id} onClick={() => setActive(o.id)}>
              {o.label} ({o.count})
            </FilterChip>
          ))}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {visible.length} {visible.length === 1 ? "resultado visible" : "resultados visibles"}
      </p>
      <ul className={`mt-5 grid ${gap === "none" ? "gap-0" : "gap-4"}`}>
        {visible.map((i, idx) => (
          <li key={idx}>{i.node}</li>
        ))}
      </ul>
    </div>
  );
}

function FilterChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`min-h-10 max-md:min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors duration-(--t-rapida) ${
        pressed ? "border-blanco bg-blanco text-ultramar" : "border-white/35 text-blanco hover:border-white"
      }`}
    >
      {children}
    </button>
  );
}
