import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClickCounters, type ClickDay, type ClickTotal } from "@/components/admin/click-counters";
import { FeeCalculator } from "@/components/admin/fee-calculator";
import { ADMIN_GATE, adminSession } from "@/lib/admin-session";
import { formatCLP } from "@/lib/domain/pricing";

export const metadata: Metadata = { title: "Administración", robots: { index: false } };

export default function AdminHome() {
  return (
    <div className="calma">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Administración</h1>
        <p className="mt-3 text-tinta-suave">Lo que está pasando en la plataforma: ventas, dinero retenido, ofertas, reclamos y verificación.</p>
        <div className="mt-8">
          <Suspense fallback={<div className="h-48 rounded-control bg-blanco" aria-busy="true" />}>
            <Clicks />
          </Suspense>
        </div>
        <div className="mt-10">
          <Suspense fallback={<div className="h-64 rounded-control bg-blanco" aria-busy="true" />}>
            <Metrics />
          </Suspense>
        </div>
        <section className="mt-10" aria-labelledby="tarifa">
          <h2 id="tarifa" className="display text-2xl text-ultramar">
            Tarifa de servicio
          </h2>
          <p className="mt-1 text-sm text-tinta-suave">
            Hoy: $2.990 o el 8% del precio de la entrada, lo que sea mayor. La paga el comprador y siempre va dentro del total que ve. En Marejada se muestra así: entrada $25.000 + comisión $2.990 = $27.990.
          </p>
          <FeeCalculator />
        </section>
      </div>
    </div>
  );
}

async function Clicks() {
  const session = await adminSession();
  if (session.kind !== "ok") return null;
  const [totals, daily] = await Promise.all([session.sb.rpc("admin_clicks"), session.sb.rpc("admin_clicks_daily", { p_days: 14 })]);
  if (totals.error || daily.error) return <p className="rounded-control bg-blanco p-5">No pudimos cargar los contadores. Recarga la página.</p>;
  return <ClickCounters totals={(totals.data as ClickTotal[] | null) ?? []} daily={(daily.data as ClickDay[] | null) ?? []} />;
}

type Counts = Record<string, number>;
interface MetricsData {
  users: number;
  listings: Counts;
  orders: Counts;
  gmv_paid: number;
  gmv_released: number;
  fees_earned: number;
  fees_pending: number;
  refunded: number;
  offers: Counts;
  offer_discount_pct: number | null;
  direct_deals: Counts;
  direct_volume: number;
  chat_messages: number;
  chat_bypass_attempts: number;
  disputes_open: number;
  disputes_refunded: number;
  disputes_released: number;
  reviews: number;
  rating_avg: number | null;
  waitlist: number;
  verifications: Counts;
  verification_overrides: number;
  verification_ms_avg: number | null;
  organizers_with_members: number;
  organizer_settings_changes: number;
  organizer_holder_reads: number;
  notifications_emailed: number;
  audit_broken_at: number | null;
}

const sum = (c: Counts, keys?: string[]) => Object.entries(c).reduce((s, [k, n]) => (keys && !keys.includes(k) ? s : s + Number(n)), 0);
const num = (n: number | null | undefined) => Number(n ?? 0).toLocaleString("es-CL");

async function Metrics() {
  const session = await adminSession();
  if (session.kind !== "ok") return <p className="rounded-control bg-blanco p-5">{ADMIN_GATE[session.kind]}</p>;
  const { data, error } = await session.sb.rpc("admin_metrics");
  if (error || !data) return <p className="rounded-control bg-blanco p-5">No pudimos cargar las métricas. Recarga la página.</p>;
  const m = data as MetricsData;
  const paidOrders = sum(m.orders, ["held", "reissued", "transferred", "checked_in", "disputed", "released"]);
  const offersSent = sum(m.offers);
  const offersClosed = sum(m.offers, ["aceptada", "pagada"]);
  const verified = sum(m.verifications);

  return (
    <div className="grid gap-8">
      {m.disputes_open > 0 && (
        <Link href="/admin/disputas" className="flex items-center justify-between gap-3 rounded-control bg-rosa px-5 py-4 font-bold text-ultramar">
          <span>{m.disputes_open === 1 ? "Hay 1 reclamo esperando resolución" : `Hay ${m.disputes_open} reclamos esperando resolución`}</span>
          <span aria-hidden="true">→</span>
        </Link>
      )}
      {m.audit_broken_at !== null && (
        <p role="alert" className="rounded-control bg-rosa-suave px-5 py-4 font-bold">
          El registro de auditoría fue alterado a partir de la fila {m.audit_broken_at}. Revísalo antes de liberar pagos.
        </p>
      )}

      <Group title="Ventas con pago protegido">
        <Stat label="Ventas pagadas" value={num(paidOrders)} />
        <Stat label="Vendido (sin tarifa)" value={formatCLP(Number(m.gmv_paid))} />
        <Stat label="Liberado a vendedores" value={formatCLP(Number(m.gmv_released))} />
        <Stat label="Tarifas cobradas" value={formatCLP(Number(m.fees_earned))} hint={`${formatCLP(Number(m.fees_pending))} por confirmar`} />
        <Stat label="Reembolsado" value={formatCLP(Number(m.refunded))} />
        <Stat label="Personas con cuenta" value={num(m.users)} />
      </Group>

      <Group title="Tratos directos">
        <Stat label="Reservas abiertas" value={num(m.direct_deals.reservada)} />
        <Stat label="Vendidas" value={num(m.direct_deals.vendida)} hint={formatCLP(Number(m.direct_volume))} />
        <Stat label="Vencidas o canceladas" value={num(Number(m.direct_deals.vencida ?? 0) + Number(m.direct_deals.cancelada ?? 0))} />
        <Stat label="Reportadas" value={num(m.direct_deals.reportada)} />
        <Stat label="Entradas publicadas" value={num(m.listings.publicada)} />
        <Stat label="Personas en lista de espera" value={num(m.waitlist)} />
      </Group>

      <Group title="¿Tiene sentido saltarse la plataforma? (H7)">
        <Stat label="Ofertas enviadas" value={num(offersSent)} hint={offersSent ? `${Math.round((offersClosed * 100) / offersSent)}% aceptadas` : undefined} />
        <Stat label="Descuento promedio aceptado" value={m.offer_discount_pct !== null ? `${String(m.offer_discount_pct).replace(".", ",")}%` : "Sin datos"} />
        <Stat label="Mensajes en el chat" value={num(m.chat_messages)} />
        <Stat label="Intentos de pasar contacto" value={num(m.chat_bypass_attempts)} hint="Teléfonos, correos o redes que se ocultaron" />
        <Stat label="Reseñas" value={num(m.reviews)} hint={m.rating_avg !== null ? `Promedio ${String(m.rating_avg).replace(".", ",")} de 5` : undefined} />
        <Stat label="Reclamos" value={num(m.disputes_open + m.disputes_refunded + m.disputes_released)} hint={`${num(m.disputes_refunded)} reembolsados, ${num(m.disputes_released)} liberados`} />
      </Group>

      <Group title="Verificación automática (H4)">
        <Stat label="Entradas verificadas" value={num(verified)} />
        <Stat label="Aprobadas solas" value={num(m.verifications.aprobada)} />
        <Stat label="A revisión manual" value={num(m.verifications.revision)} />
        <Stat label="Rechazadas" value={num(m.verifications.rechazada)} />
        <Stat label="Decisiones corregidas por una persona" value={num(m.verification_overrides)} />
        <Stat label="Tiempo promedio" value={m.verification_ms_avg !== null ? `${(Number(m.verification_ms_avg) / 1000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} s` : "Sin datos"} />
      </Group>

      <Group title="Productoras (H3)">
        <Stat label="Productoras con acceso al panel" value={num(m.organizers_with_members)} />
        <Stat label="Cambios de tope o reventa" value={num(m.organizer_settings_changes)} />
        <Stat label="Consultas de trazabilidad" value={num(m.organizer_holder_reads)} />
        <Stat label="Avisos enviados por correo" value={num(m.notifications_emailed)} />
      </Group>

      <div className="flex flex-wrap items-center gap-3">
        <a href="/admin/exportar" download className="inline-grid h-11 place-items-center rounded-control bg-ultramar px-4 font-bold text-blanco">
          Descargar ventas (CSV)
        </a>
        <p className="text-sm text-tinta-suave">Se abre en Excel o Google Sheets. Cada descarga queda en el registro de auditoría.</p>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold">{title}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-control bg-linea sm:grid-cols-3">{children}</dl>
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col-reverse justify-end bg-blanco p-4">
      <dt className="text-sm text-tinta-suave">
        {label}
        {hint && <span className="block text-xs">{hint}</span>}
      </dt>
      <dd className="display-condensada text-2xl text-ultramar">{value}</dd>
    </div>
  );
}
