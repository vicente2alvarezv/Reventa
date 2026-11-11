"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { accountStore } from "@/lib/local-store";
import { formatCLP } from "@/lib/domain/pricing";
import type { NewPurchase } from "@/lib/domain/purchases";
import { buy } from "@/lib/purchases-store";

/**
 * Demo checkout: nothing is charged. Creates the purchase (money "held"),
 * then takes the buyer to Mis entradas, where re-issue finishes a few seconds later.
 */
export function PayButton({ purchase, total, className = "" }: { purchase: Omit<NewPurchase, "holder">; total: number; className?: string }) {
  const account = accountStore.use();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (!account) {
    return (
      <div className={className}>
        <Link href="/mi-perfil" className="grid h-14 w-full place-items-center rounded-control bg-ultramar text-lg font-bold text-blanco">
          Crea tu cuenta para comprar
        </Link>
        <p className="mt-2 text-center text-sm text-tinta-suave">Toma un minuto. Después vuelves aquí y pagas.</p>
      </div>
    );
  }

  const pay = () => {
    setBusy(true);
    window.setTimeout(() => {
      buy({ ...purchase, holder: account.name });
      router.push("/mis-entradas");
    }, 1200);
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={pay}
        disabled={busy}
        aria-describedby="pago-nota"
        className="h-14 w-full rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-80"
      >
        {busy ? "Procesando pago…" : `Pagar ${formatCLP(total)}`}
      </button>
      <p id="pago-nota" className="mt-2 text-center text-sm text-tinta-suave" aria-live="polite">
        {busy ? "Tu dinero queda retenido hasta que entres al evento." : "Demostración: no se cobra nada. Verás tu entrada en Mis entradas."}
      </p>
    </div>
  );
}
