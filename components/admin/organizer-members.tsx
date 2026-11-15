"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { setOrganizerMember } from "@/app/admin/actions";

export interface OrganizerRow {
  organizer_id: string;
  name: string;
  events: number;
  members: { name: string; email: string | null; role: "owner" | "ops" | "puerta" }[];
}

const ROLE: Record<OrganizerRow["members"][number]["role"], string> = {
  owner: "Responsable (cambia el tope y ve todo)",
  ops: "Operaciones (cambia el tope y ve todo)",
  puerta: "Puerta (solo ve quién tiene cada entrada)",
};

export function OrganizerMembers({ organizer: o }: { organizer: OrganizerRow }) {
  const id = useId();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"owner" | "ops" | "puerta">("owner");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const run = (targetEmail: string, targetRole: "owner" | "ops" | "puerta" | null) =>
    start(async () => {
      setError("");
      const r = await setOrganizerMember({ organizerId: o.organizer_id, email: targetEmail, role: targetRole });
      if (!r.ok) return setError(r.error);
      setEmail("");
      router.refresh();
    });

  return (
    <article className="rounded-control bg-blanco p-5" aria-label={o.name}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{o.name}</h2>
        <p className="text-sm text-tinta-suave">
          {o.events} {o.events === 1 ? "evento" : "eventos"}
        </p>
      </div>
      {o.members.length === 0 ? (
        <p className="mt-2 text-sm text-tinta-suave">Nadie tiene acceso todavía.</p>
      ) : (
        <ul className="mt-3 divide-y divide-linea border-y border-linea">
          {o.members.map((m) => (
            <li key={m.email ?? m.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="font-bold">{m.name}</span>
                <span className="block truncate text-tinta-suave">
                  {m.email} · {ROLE[m.role]}
                </span>
              </span>
              {m.email && (
                <button type="button" disabled={pending} onClick={() => run(m.email!, null)} className="min-h-11 font-semibold text-ultramar underline underline-offset-4" aria-label={`Quitar el acceso de ${m.name}`}>
                  Quitar acceso
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Revisa el correo: falta algo.");
          run(email, role);
        }}
      >
        <label htmlFor={`${id}-correo`} className="text-sm font-bold">
          Correo de la persona
          <input id={`${id}-correo`} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 block h-12 w-full rounded-control border-2 border-linea bg-blanco px-4 text-base font-normal" />
        </label>
        <label htmlFor={`${id}-rol`} className="text-sm font-bold">
          Rol
          <select id={`${id}-rol`} value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="mt-1 block h-12 w-full rounded-control border-2 border-linea bg-blanco px-3 text-base font-normal">
            <option value="owner">Responsable</option>
            <option value="ops">Operaciones</option>
            <option value="puerta">Puerta</option>
          </select>
        </label>
        <button type="submit" disabled={pending} className="h-12 rounded-control bg-ultramar px-5 font-bold text-blanco disabled:opacity-60">
          Dar acceso
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 rounded-control bg-rosa-suave px-4 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
    </article>
  );
}
