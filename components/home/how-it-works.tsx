"use client";

import { useId, useState, type ReactNode } from "react";

interface Step {
  title: string;
  body: string;
  visual: ReactNode;
}

const inks = ["bg-blanco", "bg-amarillo", "bg-rosa", "bg-celeste", "bg-menta"];

/**
 * "Cómo funciona" with buyer/seller tabs. Each step is a sticky card that
 * stacks over the previous one as you scroll (pure CSS position: sticky).
 */
export function HowItWorks({ buyer, seller, sellerNote }: { buyer: Step[]; seller: Step[]; sellerNote: string }) {
  const [tab, setTab] = useState<"compro" | "vendo">("compro");
  const id = useId();
  const steps = tab === "compro" ? buyer : seller;

  return (
    <div>
      <div role="tablist" aria-label="Cómo funciona" className="inline-flex rounded-full bg-ultramar p-1">
        {(
          [
            ["compro", "Quiero comprar"],
            ["vendo", "Quiero vender"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            id={`${id}-${key}`}
            aria-selected={tab === key}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(key)}
            className={`min-h-11 rounded-full px-5 text-sm font-bold transition-colors duration-(--t-rapida) ${
              tab === key ? "bg-blanco text-ultramar" : "text-blanco hover:bg-white/10"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "vendo" && <p className="mt-3 text-sm text-tinta-suave">{sellerNote}</p>}

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`}>
      <ol className="mt-8 grid gap-6 pb-8">
        {steps.map((s, i) => (
          <li
            key={`${tab}-${s.title}`}
            className={`sticky rounded-[18px] ${inks[i % inks.length]} text-ultramar shadow-[0_-12px_40px_rgb(18_22_79_/_0.12)]`}
            style={{ top: `calc(5.5rem + ${i * 1.1}rem)` }}
          >
            <div className="grid min-h-[17rem] gap-6 p-6 sm:min-h-[19rem] sm:grid-cols-[1fr_15rem] sm:items-center sm:p-10">
              <div>
                <p className="display-condensada text-6xl leading-none sm:text-7xl" aria-hidden="true">
                  {i + 1}
                </p>
                <h3 className="display mt-4 text-[1.6rem] leading-none sm:text-4xl">{s.title}</h3>
                <p className="mt-3 max-w-[34rem] text-tinta">{s.body}</p>
              </div>
              <div className="hidden justify-self-center sm:block" aria-hidden="true">
                {s.visual}
              </div>
            </div>
          </li>
        ))}
      </ol>
      </div>
    </div>
  );
}
