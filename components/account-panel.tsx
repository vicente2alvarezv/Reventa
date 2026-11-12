"use client";

/**
 * Mi perfil with a real account (Supabase). The demo keeps its own header in my-profile.tsx;
 * these pieces only render when Supabase is configured.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { myListings, saveProfile, withdrawListing, type MyListing } from "@/app/mi-perfil/actions";
import { GreenCheck } from "@/components/trust";
import { reloadAccount, signOut, type AccountView } from "@/lib/account";
import { publicConfig } from "@/lib/config";
import { browserClient } from "@/lib/db/browser";
import { formatChileanMobile } from "@/lib/domain/phone";
import { formatCLP } from "@/lib/domain/pricing";

export function SignInPrompt() {
  return (
    <div>
      <h1 className="display text-[2rem] sm:text-5xl">Entra a tu cuenta</h1>
      <p className="mt-2 text-bruma">La necesitas para comprar, ofertar y publicar entradas. Solo te pedimos tu correo: te mandamos un código para entrar.</p>
      <Link href="/entrar?next=/mi-perfil" className="mt-6 inline-grid h-12 place-items-center rounded-control bg-rosa px-6 font-bold text-ultramar">
        Entrar o crear cuenta
      </Link>
    </div>
  );
}

function Check({ done, label, state }: { done: boolean; label: string; state: string }) {
  return (
    <li className="flex items-start gap-2 rounded-control border border-white/20 px-3 py-2.5 text-sm">
      {done ? <span className="mt-0.5"><GreenCheck bright /></span> : <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded-full border-2 border-white/50" />}
      <span>
        <span className="font-semibold">{label}</span>
        <span className="block text-bruma">{state}</span>
      </span>
    </li>
  );
}

export function RealAccountHeader({ account }: { account: AccountView }) {
  const complete = !!account.phone && account.termsAccepted;
  return (
    <>
      <div className="flex items-center gap-4">
        <span aria-hidden="true" className="display grid size-16 shrink-0 place-items-center rounded-full bg-rosa text-3xl text-ultramar">
          {account.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="display text-[2rem] [overflow-wrap:anywhere] sm:text-5xl">{account.name}</h1>
          <p className="truncate text-bruma">{account.email}</p>
        </div>
      </div>
      <ul className="mt-6 grid gap-2 sm:grid-cols-3" aria-label="Verificación de tu cuenta">
        <Check done={account.emailVerified} label="Correo" state={account.emailVerified ? "Verificado con código" : "Por verificar"} />
        <Check
          done={account.phoneVerified}
          label="Celular"
          state={account.phone ? (account.phoneVerified ? formatChileanMobile(account.phone) : publicConfig.smsEnabled ? "Por verificar con un código SMS" : formatChileanMobile(account.phone)) : "Agrégalo para publicar"}
        />
        <Check done={false} label="Identidad" state="La pediremos cuando vendas más seguido" />
      </ul>
      {!complete && <ProfileForm account={account} />}
      {complete && publicConfig.smsEnabled && account.phone && !account.phoneVerified && <PhoneVerification phone={account.phone} />}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        {account.isAdmin && (
          <Link href="/admin/revision" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
            Cola de revisión
          </Link>
        )}
        <button type="button" onClick={() => void signOut()} className="min-h-11 text-sm font-semibold underline underline-offset-4">
          Cerrar sesión
        </button>
      </div>
    </>
  );
}

function ProfileForm({ account }: { account: AccountView }) {
  const id = useId();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const field = "mt-1 h-12 w-full rounded-control bg-blanco px-4 text-base text-tinta";
  return (
    <form
      className="mt-6 grid gap-4 rounded-control border border-white/20 p-4 sm:grid-cols-2 sm:p-5"
      noValidate
      action={(fd) =>
        start(async () => {
          setError("");
          const r = await saveProfile(fd);
          if (!r.ok) return setError(r.error);
          await reloadAccount();
          const next = new URLSearchParams(window.location.search).get("next");
          if (next === "/vender") router.push("/vender");
        })
      }
    >
      <p className="font-bold sm:col-span-2">Completa tu perfil para comprar y publicar</p>
      <label className="font-semibold" htmlFor={`${id}-n`}>
        Nombre
        <input id={`${id}-n`} name="nombre" autoComplete="name" defaultValue={account.name === account.email.split("@")[0] ? "" : account.name} className={field} />
      </label>
      <label className="font-semibold" htmlFor={`${id}-t`}>
        Celular
        <input id={`${id}-t`} name="telefono" type="tel" inputMode="tel" autoComplete="tel" placeholder="+56 9 1234 5678" defaultValue={account.phone ?? ""} className={field} />
      </label>
      <label className="flex items-start gap-3 text-sm sm:col-span-2" htmlFor={`${id}-terms`}>
        <input id={`${id}-terms`} name="terminos" type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-rosa" />
        <span>
          Acepto los términos de uso y la política de privacidad de Revent (borrador, pendiente de revisión de abogado). Mi nombre se muestra a quien me compra; mi correo y celular, nunca.
        </span>
      </label>
      {error && (
        <p role="alert" className="rounded-control bg-rosa-suave px-4 py-2 font-semibold text-tinta sm:col-span-2">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="h-12 rounded-control bg-rosa font-bold text-ultramar disabled:opacity-60 sm:col-span-2">
        {pending ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}

/** SMS code to confirm the phone (needs an SMS provider in Supabase Auth; NEXT_PUBLIC_SMS_ENABLED=true). */
function PhoneVerification({ phone }: { phone: string }) {
  const id = useId();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const sb = browserClient();
  if (!sb) return null;
  const send = () =>
    start(async () => {
      setMsg("");
      const { error } = await sb.auth.updateUser({ phone });
      if (error) return setMsg("No pudimos enviar el SMS. Revisa el número o intenta en un minuto.");
      setSent(true);
    });
  const verify = () =>
    start(async () => {
      setMsg("");
      const { error } = await sb.auth.verifyOtp({ phone, token: code, type: "phone_change" });
      if (error) return setMsg("El código no es correcto o expiró.");
      await reloadAccount();
    });
  return (
    <div className="mt-6 rounded-control border border-white/20 p-4 sm:p-5">
      <p className="font-bold">Verifica tu celular</p>
      <p className="mt-1 text-sm text-bruma">Te mandamos un código por SMS a {formatChileanMobile(phone)}. Lo pedimos una sola vez, para que nadie publique a tu nombre.</p>
      {!sent ? (
        <button type="button" onClick={send} disabled={pending} className="mt-4 h-12 rounded-control bg-rosa px-5 font-bold text-ultramar disabled:opacity-60">
          {pending ? "Enviando…" : "Enviar código"}
        </button>
      ) : (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label htmlFor={`${id}-sms`} className="font-semibold">
            Código de 6 dígitos
            <input
              id={`${id}-sms`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="mt-1 block h-12 w-40 rounded-control bg-blanco px-4 text-center text-xl tracking-[0.3em] text-tinta"
            />
          </label>
          <button type="button" onClick={verify} disabled={pending || code.length !== 6} className="h-12 rounded-control bg-rosa px-5 font-bold text-ultramar disabled:opacity-60">
            Verificar
          </button>
        </div>
      )}
      {msg && <p role="alert" className="mt-3 text-sm font-semibold">{msg}</p>}
    </div>
  );
}

const statusChip: Record<MyListing["status"], { label: string; cls: string }> = {
  publicada: { label: "Verificada y publicada", cls: "bg-verde-fondo text-verde" },
  reservada: { label: "Reservada: esperando el pago", cls: "bg-celeste-fondo text-ultramar" },
  revision: { label: "En revisión", cls: "bg-celeste-fondo text-ultramar" },
  rechazada: { label: "No publicada", cls: "bg-rosa-suave text-tinta" },
  retirada: { label: "Retirada", cls: "bg-hielo text-tinta-suave" },
  vendida: { label: "Vendida", cls: "bg-verde-fondo text-verde" },
};

export function RealListings() {
  const [items, setItems] = useState<MyListing[] | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    let alive = true;
    void myListings().then((l) => alive && setItems(l));
    return () => {
      alive = false;
    };
  }, []);
  if (items === null) return <div className="mt-5 h-24 rounded-control bg-blanco" aria-busy="true" />;
  if (items.length === 0)
    return <p className="mt-5 rounded-control bg-blanco p-5">¿Tienes una entrada que no vas a usar? Publícala en menos de 2 minutos y cobra cuando el comprador entre.</p>;
  return (
    <ul className="mt-5 grid gap-3">
      {items.map((l) => (
        <li key={l.id} className="rounded-control bg-blanco p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold">{l.eventName}</p>
              <p className="text-sm text-tinta-suave">
                {l.ticketType}, a {formatCLP(l.price)}
              </p>
            </div>
            <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${statusChip[l.status].cls}`}>
              {l.status === "publicada" && <GreenCheck size={14} />} {statusChip[l.status].label}
            </span>
          </div>
          {l.status !== "publicada" && l.reasons.length > 0 && <p className="mt-2 text-sm text-tinta-suave">{l.reasons[0]}</p>}
          {(l.status === "publicada" || l.status === "revision") && (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await withdrawListing(l.id);
                  if (r.ok) setItems((prev) => prev?.map((x) => (x.id === l.id ? { ...x, status: "retirada" } : x)) ?? null);
                })
              }
              className="mt-3 min-h-11 text-sm font-semibold text-ultramar underline underline-offset-4"
            >
              Retirar publicación
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
