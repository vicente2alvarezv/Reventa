import type { Metadata } from "next";
import { Suspense } from "react";
import { DisputeCard, type DisputeItem } from "@/components/admin/dispute-card";
import { ADMIN_GATE, adminSession } from "@/lib/admin-session";

export const metadata: Metadata = { title: "Reclamos", robots: { index: false } };

export default function DisputesPage() {
  return (
    <div className="calma">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Reclamos</h1>
        <p className="mt-3 text-tinta-suave">
          Compras donde el comprador reportó un problema. El pago está retenido hasta que decidas: reembolsar devuelve el total al comprador; liberar le paga al vendedor. El motivo que escribas lo ven los dos.
        </p>
        <div className="mt-8">
          <Suspense fallback={<div className="h-48 rounded-control bg-blanco" aria-busy="true" />}>
            <Disputes />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

interface ChatRow {
  id: number;
  from_buyer: boolean;
  body_original: string;
  flagged: boolean;
  created_at: string;
}

async function Disputes() {
  const session = await adminSession();
  if (session.kind !== "ok") return <p className="rounded-control bg-blanco p-5">{ADMIN_GATE[session.kind]}</p>;
  const { data, error } = await session.sb.rpc("admin_disputes");
  if (error) return <p className="rounded-control bg-blanco p-5">No pudimos cargar los reclamos. Recarga la página.</p>;
  const rows = (data as Omit<DisputeItem, "chat">[] | null) ?? [];
  if (rows.length === 0) return <p className="rounded-control bg-blanco p-5">No hay reclamos. Cuando un comprador reporte un problema, aparece aquí.</p>;

  // The conversation helps decide: load it for the open ones.
  const items: DisputeItem[] = await Promise.all(
    rows.map(async (r) => {
      if (r.status !== "abierta" || r.messages === 0) return { ...r, chat: [] };
      const { data: chat } = await session.sb.rpc("admin_order_chat", { p_order: r.order_id });
      return { ...r, chat: ((chat as ChatRow[] | null) ?? []).map((m) => ({ id: m.id, fromBuyer: m.from_buyer, body: m.body_original, flagged: m.flagged, at: m.created_at })) };
    }),
  );
  const open = items.filter((i) => i.status === "abierta");
  const closed = items.filter((i) => i.status !== "abierta");

  return (
    <div className="grid gap-10">
      <section aria-labelledby="abiertos">
        <h2 id="abiertos" className="text-lg font-bold">
          Por resolver ({open.length})
        </h2>
        {open.length === 0 ? (
          <p className="mt-3 rounded-control bg-blanco p-5">Nada pendiente.</p>
        ) : (
          <ul className="mt-3 grid gap-4">
            {open.map((i) => (
              <li key={i.order_id}>
                <DisputeCard item={i} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {closed.length > 0 && (
        <section aria-labelledby="resueltos">
          <h2 id="resueltos" className="text-lg font-bold">
            Resueltos ({closed.length})
          </h2>
          <ul className="mt-3 grid gap-4">
            {closed.map((i) => (
              <li key={i.order_id}>
                <DisputeCard item={i} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
