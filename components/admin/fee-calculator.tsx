"use client";

import { useId, useState } from "react";
import { parseClp } from "@/lib/domain/offers";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";

/** What a buyer pays and what Revent keeps for a given ticket price, with today's rule. */
export function FeeCalculator() {
  const id = useId();
  const [raw, setRaw] = useState("25.500");
  const price = parseClp(raw);
  const ok = Number.isInteger(price) && price >= 1000 && price <= 5_000_000;
  const b = ok ? priceBreakdown(price) : null;
  return (
    <div className="mt-4 grid gap-4 rounded-control bg-blanco p-5 sm:grid-cols-[14rem_1fr] sm:items-end">
      <label htmlFor={`${id}-precio`} className="text-sm font-bold">
        Precio de la entrada
        <input id={`${id}-precio`} inputMode="numeric" value={raw} onChange={(e) => setRaw(e.target.value)} className="mt-1 block h-12 w-full rounded-control border-2 border-linea bg-blanco px-4 text-base font-normal" />
      </label>
      <dl className="grid grid-cols-3 gap-3" aria-live="polite">
        <div>
          <dt className="text-sm text-tinta-suave">Tarifa</dt>
          <dd className="display-condensada text-2xl text-ultramar">{b ? formatCLP(b.fee) : "—"}</dd>
        </div>
        <div>
          <dt className="text-sm text-tinta-suave">Paga el comprador</dt>
          <dd className="display-condensada text-2xl text-ultramar">{b ? formatCLP(b.total) : "—"}</dd>
        </div>
        <div>
          <dt className="text-sm text-tinta-suave">Tarifa sobre el precio</dt>
          <dd className="display-condensada text-2xl text-ultramar">{b ? `${((b.fee * 100) / b.price).toLocaleString("es-CL", { maximumFractionDigits: 1 })}%` : "—"}</dd>
        </div>
      </dl>
    </div>
  );
}
