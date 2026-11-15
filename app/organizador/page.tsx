import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrganizerPanel, type OrganizerEvent } from "@/components/organizer-panel";
import { isSupabaseConfigured } from "@/lib/config";
import { seedUuid } from "@/lib/data/ids";
import { exampleOrganizerPanel } from "@/lib/data/organizer-example";
import { events as catalog } from "@/lib/data/seed";
import { currentUser, userClient } from "@/lib/db/server";

export const metadata: Metadata = {
  title: "Para productoras",
  description: "Controla la reventa de tus eventos: tope de precio, quién tiene cada entrada y cuánta gente quedó sin entrada.",
};

const regulatedByUuid = new Map(catalog.map((e) => [seedUuid(e.id), e.regulated === "ley_19327"]));

export default function OrganizerPage() {
  return (
    <div className="calma">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Para productoras</h1>
        <p className="mt-3 max-w-[40rem] text-tinta-suave">
          La reventa de tus entradas va a existir igual. Aquí la ves y la ordenas: fijas hasta cuánto se puede revender, sabes quién tiene cada entrada antes de abrir las puertas y cuánta gente se quedó sin la suya.
        </p>
        <div className="mt-8">
          <Suspense fallback={<div className="h-64 rounded-control bg-blanco" aria-busy="true" />}>
            <Panels />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

interface EventRow {
  event_id: string;
  slug: string;
  name: string;
  starts_at: string;
  direct_deal: boolean;
  cap_pct: number | string;
  resale_enabled: boolean;
  official_from: number | null;
  published: number;
  price_avg: number | null;
  price_min: number | null;
  sold: number;
  volume: number;
  reserved: number;
  waiting: number;
  disputes: number;
}

const toEvent = (r: EventRow): OrganizerEvent => ({
  eventId: r.event_id,
  slug: r.slug,
  name: r.name,
  startsAt: r.starts_at,
  directDeal: r.direct_deal,
  capPct: Number(r.cap_pct),
  resaleEnabled: r.resale_enabled,
  officialFrom: r.official_from,
  published: r.published,
  priceAvg: r.price_avg,
  priceMin: r.price_min,
  sold: r.sold,
  volume: r.volume,
  reserved: r.reserved,
  waiting: r.waiting,
  disputes: r.disputes,
  regulated: regulatedByUuid.get(r.event_id) ?? false,
});

async function Panels() {
  const real = isSupabaseConfigured();
  const user = real ? await currentUser() : null;
  const sb = user ? await userClient() : null;
  const orgs = sb ? (((await sb.rpc("my_organizations")).data as { organizer_id: string; name: string; role: "owner" | "ops" | "puerta" }[] | null) ?? []) : [];

  if (sb && orgs.length > 0) {
    const panels = await Promise.all(
      orgs.map(async (o) => {
        const { data } = await sb.rpc("organizer_events", { p_org: o.organizer_id });
        return { ...o, events: ((data as EventRow[] | null) ?? []).map(toEvent) };
      }),
    );
    return (
      <div className="grid gap-12">
        {panels.map((p) => (
          <OrganizerPanel key={p.organizer_id} name={p.name} role={p.role} events={p.events} example={false} />
        ))}
      </div>
    );
  }

  const example = exampleOrganizerPanel();
  return (
    <div className="grid gap-8">
      <div className="rounded-control bg-blanco p-5">
        <p className="font-bold">{user ? "Tu cuenta todavía no está asociada a una productora." : "¿Organizas eventos?"}</p>
        <p className="mt-1 text-sm text-tinta-suave">
          {user
            ? "Cuando el equipo de Revent te dé acceso, aquí vas a ver tus eventos. Mientras, este es un panel de ejemplo."
            : "Con una cuenta asociada a tu productora ves aquí tus eventos reales. Abajo hay un panel de ejemplo para que veas cómo funciona."}
        </p>
        {!user && real && (
          <Link href="/entrar?next=%2Forganizador" className="mt-3 inline-grid h-11 place-items-center rounded-control bg-ultramar px-4 font-bold text-blanco">
            Entrar con mi cuenta
          </Link>
        )}
      </div>
      <OrganizerPanel name={example.name} role="owner" events={example.events} example />
    </div>
  );
}
