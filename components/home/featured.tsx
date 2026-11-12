"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ExampleTag } from "@/components/example-tag";
import { useRotation } from "@/components/home/motion";

export interface FeaturedItem {
  slug: string;
  name: string;
  where: string;
  from: string | null;
  count: number;
  /** Demo event: shown with the "Ejemplo" tag. */
  example?: boolean;
}

/** Big rotating headline under the poster tape: one event at a time. */
export function FeaturedRotator({ items }: { items: FeaturedItem[] }) {
  const [index, setIndex] = useRotation(items.length);
  const [dir, setDir] = useState<"izq" | "der" | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const item = items[index];
  if (!item) return null;

  const go = (step: 1 | -1) => {
    setDir(step === 1 ? "izq" : "der");
    setIndex((index + step + items.length) % items.length);
  };
  // One slide per swipe, whatever the swipe distance.
  const onDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
    swiped.current = false;
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      swiped.current = true;
      go(dx < 0 ? 1 : -1);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div
        className="touch-pan-y select-none"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (start.current = null)}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.preventDefault();
            swiped.current = false;
          }
        }}
      >
      <div key={item.slug} className={`${dir === "izq" ? "entra-izq" : dir === "der" ? "entra-der" : "entra"} min-h-[10.5rem] sm:min-h-[9rem]`}>
        <Link href={`/evento/${item.slug}`} draggable={false} className="group block">
          {item.example && <ExampleTag className="mb-2" />}
          <p className="display text-[2rem] leading-[0.95] group-hover:underline group-hover:decoration-rosa group-hover:underline-offset-8 sm:text-5xl lg:text-6xl">
            {item.name}
          </p>
          <p className="mt-3 text-bruma">
            {item.where}
            {item.from && (
              <>
                {". "}
                <span className="font-semibold text-blanco">
                  {item.count} {item.count === 1 ? "entrada" : "entradas"} desde {item.from}
                </span>
              </>
            )}
          </p>
        </Link>
      </div>
      </div>
      <div className="mt-4 flex gap-1.5 max-md:-ml-0.5 max-md:mt-1 max-md:gap-0" role="group" aria-label="Elegir evento destacado">
        {items.map((it, i) => (
          <button
            key={it.slug}
            type="button"
            onClick={() => {
              setDir(i > index ? "izq" : "der");
              setIndex(i);
            }}
            aria-label={it.name}
            aria-current={i === index ? "true" : undefined}
            className="grid size-6 place-items-center max-md:h-11 max-md:w-7"
          >
            <span className={`block h-1.5 rounded-full transition-all duration-(--t-media) ${i === index ? "w-6 bg-rosa" : "w-1.5 bg-white/45"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
