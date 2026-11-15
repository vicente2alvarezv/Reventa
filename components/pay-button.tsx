"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { payOrder } from "@/app/comprar/actions";
import { useAccount } from "@/lib/account";
import { isSupabaseConfigured } from "@/lib/config";
import { formatCLP } from "@/lib/domain/pricing";
import type { NewPurchase } from "@/lib/domain/purchases";
import { isRealListingId } from "@/lib/offers-real";
import { reloadOrders } from "@/lib/orders";
import { buy } from "@/lib/purchases-store";

/**
 * Checkout button. A real listing (published by a real account) creates an order: the listing is
 * reserved, the payment provider is charged and the money is held (today the provider is a test
 * one: nothing is charged). A demo listing keeps the purchase in this browser. Either way the buyer
 * lands in Mis entradas.
 */
export function PayButton({ purchase, total, className = "" }: { purchase: Omit<NewPurchase, "holder">; total: number; className?: string }) {
  const account = useAccount();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; gone: boolean } | null>(null);
  const real = isRealListingId(purchase.listingId);

  if (account === undefined) return <div className={`h-14 ${className}`} aria-busy="true" />;

  if (!account) {
    // With real accounts the purchase survives the login round trip in the URL (?next=).
    const href = isSupabaseConfigured() ? `/entrar?next=${encodeURIComponent(`/comprar/${purchase.listingId}`)}` : "/mi-perfil";
    return (
      <div className={className}>
        <Link href={href} className="grid h-14 w-full place-items-center rounded-control bg-ultramar text-lg font-bold text-blanco">
          Crea tu cuenta para comprar
        </Link>
        <p className="mt-2 text-center text-sm text-tinta-suave">Toma un minuto. Después vuelves aquí y pagas.</p>
      </div>
    );
  }

  const pay = () => {
    setBusy(true);
    setError(null);
    if (real) {
      void payOrder({ listingId: purchase.listingId })
        .then((r) => {
          if (r.ok) {
            reloadOrders();
            router.push("/mis-entradas");
          } else {
            setError({ text: r.error, gone: r.code === "no_disponible" || r.code === "evento_pasado" });
            setBusy(false);
          }
        })
        .catch(() => {
          setError({ text: "No pudimos completar la compra. No se cobró nada: inténtalo de nuevo.", gone: false });
          setBusy(false);
        });
      return;
    }
    window.setTimeout(() => {
      buy({ ...purchase, holder: account.name });
      router.push("/mis-entradas");
    }, 1200);
  };

  return (
    <div className={className}>
      {error && (
        <div role="alert" className="mb-2 rounded-control bg-rosa-suave px-4 py-3 text-sm font-semibold text-tinta">
          {error.text}
          {error.gone && (
            <Link href={`/evento/${purchase.eventSlug}`} className="mt-1 block text-ultramar underline underline-offset-4">
              Ver otras entradas de {purchase.eventName}
            </Link>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={pay}
        disabled={busy || error?.gone}
        aria-describedby="pago-nota"
        className="h-14 w-full rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-80"
      >
        {busy ? "Procesando pago…" : `Pagar ${formatCLP(total)}`}
      </button>
      <p id="pago-nota" className="mt-2 text-center text-sm text-tinta-suave" aria-live="polite">
        {busy
          ? "Tu dinero queda retenido hasta después del evento."
          : real
            ? "Pago de prueba: todavía no se cobra dinero real. Verás tu entrada en Mis entradas."
            : "Demostración: no se cobra nada. Verás tu entrada en Mis entradas."}
      </p>
    </div>
  );
}
