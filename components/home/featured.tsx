"use client";

import Link from "next/link";
import { useRotation } from "@/components/home/motion";

export interface FeaturedItem {
  slug: string;
  name: string;
  where: string;
  from: string | null;
  count: number;
}

/** Big rotating headline under the poster tape: one event at a time. */
export function FeaturedRotator({ items }: { items: FeaturedItem[] }) {
  const [index, setIndex] = useRotation(items.length);
  const item = items[index];
  if (!item) return null;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <div key={item.slug} className="entra min-h-[10.5rem] sm:min-h-[9rem]">
        <Link href={`/evento/${item.slug}`} className="group block">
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
      <div className="mt-4 flex gap-1.5" role="group" aria-label="Elegir evento destacado">
        {items.map((it, i) => (
          <button
            key={it.slug}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={it.name}
            aria-current={i === index ? "true" : undefined}
            className="grid size-6 place-items-center"
          >
            <span className={`block h-1.5 rounded-full transition-all duration-(--t-media) ${i === index ? "w-6 bg-rosa" : "w-1.5 bg-white/45"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
