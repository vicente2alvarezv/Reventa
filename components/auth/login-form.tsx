"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { useDevice } from "@/components/mobile/device";
import { reloadAccount, useAccount } from "@/lib/account";
import { isSupabaseConfigured, publicConfig, safeNext } from "@/lib/config";
import { browserClient } from "@/lib/db/browser";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/* Supabase's email code length is a project setting (6 by default in older projects, 8 in newer). */
const MAX_CODE = 8;
const CODE = /^\d{6,8}$/;

/** Explains why an email link did not sign the user in (reason set by /auth/callback). */
function linkError(reason: string | null): string {
  switch (reason) {
    case null:
      return "";
    case "otro-navegador":
      return "Tu correo quedó confirmado, pero el enlace se abrió en otro navegador (por ejemplo, el de Gmail). Pide un código nuevo aquí y ábrelo en Safari o Chrome, o escribe el código si el correo lo trae.";
    case "expirado":
      return "El enlace ya se usó o venció. Pide uno nuevo.";
    default:
      return "No pudimos completar el ingreso. Intenta de nuevo.";
  }
}
const RESEND_SECONDS = 60;

/**
 * Email + 6-digit code (PLAN mobile rules): one field per step, `one-time-code` so iOS and
 * Android offer the code from the mail notification. Google is hidden inside Instagram/TikTok
 * browsers, where Google blocks sign-in (403 disallowed_useragent).
 */
export function LoginForm() {
  const id = useId();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const device = useDevice();
  const account = useAccount();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState(() => linkError(params.get("error")));
  const [cooldown, setCooldown] = useState(0);
  const [pending, start] = useTransition();
  const sb = browserClient();

  useEffect(() => {
    if (account) router.replace(next);
  }, [account, next, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  if (!isSupabaseConfigured() || !sb) {
    return (
      <div className="rounded-control bg-blanco p-5">
        <p>En esta versión de demostración la cuenta se crea en Mi perfil y queda guardada solo en este navegador.</p>
        <Link href="/mi-perfil" className="mt-4 inline-grid h-12 place-items-center rounded-control bg-ultramar px-5 font-bold text-blanco">
          Ir a Mi perfil
        </Link>
      </div>
    );
  }

  const sendCode = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!EMAIL.test(clean)) return setError("Revisa tu correo: falta algo.");
    setError("");
    start(async () => {
      // The email carries both the 6-digit code and a link; the link lands on /auth/callback.
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
      const { error: err } = await sb.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true, emailRedirectTo } });
      if (err) {
        setError(
          err.status === 429
            ? "Pediste varios códigos seguidos. Espera un minuto y vuelve a intentar."
            : (err.status ?? 0) >= 500
              ? `No pudimos enviar el correo (el servicio de correo falló). Intenta en unos minutos. Detalle: ${err.message}`
              : "No pudimos enviar el código. Revisa el correo e intenta de nuevo.",
        );
        return;
      }
      setEmail(clean);
      setStep("code");
      setCooldown(RESEND_SECONDS);
    });
  };

  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!CODE.test(code)) return setError("Escribe el código completo que te llegó por correo.");
    setError("");
    start(async () => {
      const { error: err } = await sb.auth.verifyOtp({ email, token: code, type: "email" });
      if (err) {
        setError("El código no es correcto o ya expiró. Revisa el último correo que te llegó.");
        return;
      }
      await reloadAccount();
      router.replace(next);
    });
  };

  const google = () =>
    start(async () => {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
      const { error: err } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
      if (err) setError("No pudimos abrir Google. Entra con tu correo.");
    });

  const field = "mt-1 h-12 w-full rounded-control border-2 border-linea bg-blanco px-4 text-base font-normal focus:border-ultramar focus:outline-none";
  const showGoogle = publicConfig.googleEnabled && device !== null && !device.inApp;

  return (
    <div className="grid gap-4 rounded-control bg-blanco p-5 sm:p-6">
      {step === "email" ? (
        <form onSubmit={sendCode} noValidate className="grid gap-4">
          <label htmlFor={`${id}-email`} className="font-bold">
            Correo
            <input
              id={`${id}-email`}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="send"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
            />
          </label>
          <button type="submit" disabled={pending} className="h-14 rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-60">
            {pending ? "Enviando…" : "Enviarme el código"}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} noValidate className="grid gap-4">
          <p>
            Te mandamos un correo a <span className="font-bold">{email}</span>: escribe aquí el código o toca el enlace del correo desde este mismo teléfono. Revisa también la carpeta de spam.
          </p>
          <label htmlFor={`${id}-code`} className="font-bold">
            Código del correo
            <input
              id={`${id}-code`}
              inputMode="numeric"
              autoComplete="one-time-code"
              enterKeyHint="go"
              maxLength={MAX_CODE}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, MAX_CODE))}
              className={`${field} text-center text-2xl tracking-[0.4em]`}
              autoFocus
            />
          </label>
          <button type="submit" disabled={pending || !CODE.test(code)} className="h-14 rounded-control bg-ultramar text-lg font-bold text-blanco disabled:opacity-60">
            {pending ? "Revisando…" : "Entrar"}
          </button>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <button type="button" onClick={() => { setStep("email"); setCode(""); setError(""); }} className="min-h-11 font-semibold text-ultramar underline underline-offset-4">
              Cambiar correo
            </button>
            <button type="button" onClick={() => sendCode()} disabled={cooldown > 0 || pending} className="min-h-11 font-semibold text-ultramar underline underline-offset-4 disabled:text-tinta-suave disabled:no-underline">
              {cooldown > 0 ? `Reenviar en ${cooldown} s` : "Reenviar código"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-control bg-rosa-suave px-4 py-3 font-semibold text-tinta">
          {error}
        </p>
      )}

      {step === "email" && showGoogle && (
        <>
          <p className="text-center text-sm text-tinta-suave">o</p>
          <button type="button" onClick={google} disabled={pending} className="h-12 rounded-control border-2 border-ultramar font-bold text-ultramar">
            Continuar con Google
          </button>
        </>
      )}
      {step === "email" && device?.inApp && publicConfig.googleEnabled && (
        <p className="text-sm text-tinta-suave">Para entrar con Google, abre esta página en Safari o Chrome: dentro de {device.inApp} Google no lo permite.</p>
      )}
      <p className="text-sm text-tinta-suave">Al entrar aceptas que te escribamos sobre tus compras y ventas. Nunca mostramos tu correo a otros usuarios.</p>
    </div>
  );
}
