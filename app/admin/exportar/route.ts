import { adminSession } from "@/lib/admin-session";
import { toCsv } from "@/lib/domain/csv";
import { escrowLabel, type EscrowState } from "@/lib/domain/escrow";

interface Row {
  order_id: string;
  created_at: string;
  state: EscrowState;
  event_name: string;
  ticket_type: string;
  price: number;
  fee: number;
  total: number;
  buyer: string;
  seller: string;
  via_offer: boolean;
  released_at: string | null;
}

const day = (iso: string | null) => (iso ? new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago", dateStyle: "short", timeStyle: "short" }).format(new Date(iso)) : "");

/** Every order as a CSV file. Admins only; the SQL function checks the role and records the download. */
export async function GET() {
  const session = await adminSession();
  if (session.kind !== "ok") return new Response("No autorizado", { status: session.kind === "anon" ? 401 : 403 });
  const { data, error } = await session.sb.rpc("admin_orders_export");
  if (error) return new Response("No se pudo exportar", { status: 500 });
  const csv = toCsv(
    ["Orden", "Fecha", "Estado", "Evento", "Tipo de entrada", "Precio", "Tarifa", "Total", "Comprador", "Vendedor", "Por oferta", "Pago liberado"],
    ((data as Row[] | null) ?? []).map((r) => [r.order_id, day(r.created_at), escrowLabel(r.state).title, r.event_name, r.ticket_type, r.price, r.fee, r.total, r.buyer, r.seller, r.via_offer, day(r.released_at)]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="revent-ventas-${stamp}.csv"`, "Cache-Control": "no-store" },
  });
}
