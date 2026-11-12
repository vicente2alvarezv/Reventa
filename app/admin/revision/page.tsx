import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoQueue, ReviewCard, type QueueItem } from "@/components/admin/review-queue";
import { isSupabaseConfigured } from "@/lib/config";
import { seedUuid } from "@/lib/data/ids";
import { events } from "@/lib/data/seed";
import type { VerificationStep } from "@/lib/domain/verification";
import type { TicketReading } from "@/lib/domain/ticket-reading";
import { adminClient, currentUser } from "@/lib/db/server";

export const metadata: Metadata = { title: "Cola de revisión", robots: { index: false } };

export default function ReviewPage() {
  return (
    <div className="calma">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Cola de revisión</h1>
        <p className="mt-3 text-tinta-suave">
          Entradas que la verificación automática no quiso aprobar sola. Una persona decide: aprobar las publica, rechazar avisa al vendedor con tu motivo.
        </p>
        <div className="mt-8">
          {isSupabaseConfigured() ? (
            <Suspense fallback={<div className="h-48 rounded-control bg-blanco" aria-busy="true" />}>
              <RealQueue />
            </Suspense>
          ) : (
            <DemoQueue />
          )}
        </div>
      </div>
    </div>
  );
}

const byEventId = new Map(events.map((e) => [seedUuid(e.id), e]));
const byTypeId = new Map(events.flatMap((e) => e.ticketTypes.map((t) => [seedUuid(t.id), t] as const)));

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

async function RealQueue() {
  const user = await currentUser();
  if (!user) return <p className="rounded-control bg-blanco p-5">Entra con tu cuenta de revisor para ver la cola.</p>;
  if (!user.isAdmin) return <p className="rounded-control bg-blanco p-5">Tu cuenta no tiene acceso a la cola de revisión.</p>;
  const admin = adminClient();
  if (!admin) return <p className="rounded-control bg-blanco p-5">Falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor.</p>;

  const since = daysAgo(7);
  const [{ data: rows }, { data: week }] = await Promise.all([
    admin
      .from("verifications")
      .select("id, risk_score, reasons, steps, reading, duration_ms, created_at, tickets(event_id, ticket_type_id, file_path, image_path, owner_id), listings(price, paid_price)")
      .eq("decision", "revision")
      .is("review_decision", null)
      .order("risk_score", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(50),
    admin.from("verifications").select("decision, review_decision, duration_ms").gte("created_at", since).limit(5000),
  ]);

  type Row = {
    id: string;
    risk_score: number;
    reasons: string[];
    steps: VerificationStep[];
    reading: TicketReading | null;
    duration_ms: number;
    created_at: string;
    tickets: { event_id: string; ticket_type_id: string; file_path: string; image_path: string | null; owner_id: string } | null;
    listings: { price: number; paid_price: number } | null;
  };
  const list = (rows ?? []) as unknown as Row[];
  const owners = [...new Set(list.map((r) => r.tickets?.owner_id).filter(Boolean))] as string[];
  const { data: profiles } = owners.length ? await admin.from("profiles").select("user_id, display_name, completed_sales, claims").in("user_id", owners) : { data: [] };
  const items: QueueItem[] = await Promise.all(
    list.map(async (r) => {
      const ev = r.tickets ? byEventId.get(r.tickets.event_id) : undefined;
      const tt = r.tickets ? byTypeId.get(r.tickets.ticket_type_id) : undefined;
      const path = r.tickets?.image_path ?? r.tickets?.file_path ?? null;
      const signed = path ? await admin.storage.from("entradas").createSignedUrl(path, 600) : null;
      const pdf = r.tickets?.file_path?.endsWith(".pdf") ? await admin.storage.from("entradas").createSignedUrl(r.tickets.file_path, 600) : null;
      const seller = profiles?.find((p) => p.user_id === r.tickets?.owner_id);
      return {
        id: r.id,
        eventName: ev?.name ?? "Evento desconocido",
        eventDate: ev?.startsAt ?? null,
        ticketType: tt?.name ?? "",
        officialPrice: tt?.officialPrice ?? null,
        price: r.listings?.price ?? null,
        paidPrice: r.listings?.paid_price ?? null,
        sellerName: seller?.display_name ?? "Vendedor",
        sellerHistory: seller ? `${seller.completed_sales} ventas, ${seller.claims} reclamos` : "",
        riskScore: r.risk_score,
        reasons: r.reasons,
        steps: r.steps,
        reading: r.reading,
        imageUrl: signed?.data?.signedUrl ?? null,
        pdfUrl: pdf?.data?.signedUrl ?? null,
        createdAt: r.created_at,
      };
    }),
  );

  const w = week ?? [];
  const reviewed = w.filter((x) => x.review_decision);
  const overturned = reviewed.filter((x) => x.review_decision === "aprobada").length;
  const avg = w.length ? Math.round(w.reduce((s, x) => s + x.duration_ms, 0) / w.length / 100) / 10 : 0;
  const stat = (label: string, value: string) => (
    <div className="rounded-control bg-blanco p-4">
      <dt className="text-sm text-tinta-suave">{label}</dt>
      <dd className="display-condensada text-2xl">{value}</dd>
    </div>
  );
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Últimos 7 días">
        {stat("Verificadas (7 días)", String(w.length))}
        {stat("Aprobadas solas", w.length ? `${Math.round((w.filter((x) => x.decision === "aprobada").length / w.length) * 100)}%` : "—")}
        {stat("Revisión aprobada por persona", reviewed.length ? `${Math.round((overturned / reviewed.length) * 100)}%` : "—")}
        {stat("Tiempo promedio", `${avg.toLocaleString("es-CL")} s`)}
      </dl>
      <h2 className="display mt-10 text-2xl text-ultramar">{items.length ? `${items.length} por revisar` : "Nada por revisar"}</h2>
      <ul className="mt-5 grid gap-5">
        {items.map((it) => (
          <li key={it.id}>
            <ReviewCard item={it} />
          </li>
        ))}
      </ul>
    </>
  );
}
