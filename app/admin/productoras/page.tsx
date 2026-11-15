import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrganizerMembers, type OrganizerRow } from "@/components/admin/organizer-members";
import { ADMIN_GATE, adminSession } from "@/lib/admin-session";

export const metadata: Metadata = { title: "Productoras", robots: { index: false } };

export default function OrganizersAdminPage() {
  return (
    <div className="calma">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="display text-[2rem] text-ultramar sm:text-5xl">Productoras</h1>
        <p className="mt-3 text-tinta-suave">
          Quién puede entrar al{" "}
          <Link href="/organizador" className="font-semibold text-ultramar underline underline-offset-4">
            panel de cada productora
          </Link>
          : ver la reventa de sus eventos, fijar el tope de precio y descargar quién tiene cada entrada. La persona debe haber entrado al sitio al menos una vez con ese correo.
        </p>
        <div className="mt-8">
          <Suspense fallback={<div className="h-48 rounded-control bg-blanco" aria-busy="true" />}>
            <Organizers />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function Organizers() {
  const session = await adminSession();
  if (session.kind !== "ok") return <p className="rounded-control bg-blanco p-5">{ADMIN_GATE[session.kind]}</p>;
  const { data, error } = await session.sb.rpc("admin_organizers");
  if (error) return <p className="rounded-control bg-blanco p-5">No pudimos cargar las productoras. Recarga la página.</p>;
  const rows = ((data as OrganizerRow[] | null) ?? []).sort((a, b) => b.members.length - a.members.length || a.name.localeCompare(b.name, "es"));
  return (
    <ul className="grid gap-4">
      {rows.map((o) => (
        <li key={o.organizer_id}>
          <OrganizerMembers organizer={o} />
        </li>
      ))}
    </ul>
  );
}
