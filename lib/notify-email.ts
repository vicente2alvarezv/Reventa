import "server-only";
import nodemailer from "nodemailer";
import { BRAND } from "@/lib/brand";
import type { ServerDb } from "@/lib/payments/process";
import { serverEnv } from "@/lib/server-env";

const NAME = BRAND.name;

/**
 * E-mail copy of the in-app notifications (PLAN M3). The `notifications` table is the outbox:
 * email_outbox() hands out each row at most three times and mark_emailed() closes it, so a person
 * never gets the same notice twice. Without SMTP_* variables nothing is sent (and nothing is lost:
 * the notice is still in Mi perfil).
 */
interface OutboxRow {
  id: number;
  email: string | null;
  name: string | null;
  title: string;
  body: string;
  href: string;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

export function renderEmail(row: Pick<OutboxRow, "name" | "title" | "body" | "href">, siteUrl: string): { subject: string; text: string; html: string } {
  const url = `${siteUrl.replace(/\/$/, "")}${row.href}`;
  const hello = row.name ? `Hola, ${row.name}:` : "Hola:";
  const text = `${hello}\n\n${row.title}\n${row.body}\n\nVer en ${NAME}: ${url}\n\nRecibes este correo porque tienes una cuenta en ${NAME}. No respondas a este mensaje.`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f3f4fb;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#14153a">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
<p style="font-weight:800;font-size:20px;letter-spacing:-0.02em;margin:0 0 16px">${escapeHtml(NAME)}</p>
<div style="background:#ffffff;border-radius:14px;padding:24px">
<p style="margin:0 0 12px">${escapeHtml(hello)}</p>
<h1 style="font-size:20px;line-height:1.25;margin:0 0 8px">${escapeHtml(row.title)}</h1>
<p style="margin:0 0 20px;line-height:1.5">${escapeHtml(row.body)}</p>
<a href="${escapeHtml(url)}" style="display:inline-block;background:#1f3bd6;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Ver en ${escapeHtml(NAME)}</a>
</div>
<p style="font-size:12px;color:#5a5c7a;margin:16px 0 0">Recibes este correo porque tienes una cuenta en ${escapeHtml(NAME)}. No respondas a este mensaje.</p>
</div></body></html>`;
  return { subject: row.title, text, html };
}

/** Sends what is pending. Returns how many went out. Never throws: e-mail must not break a purchase. */
export async function flushEmailOutbox(db: ServerDb | null, limit = 20): Promise<number> {
  const env = serverEnv();
  if (!db || !env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) return 0;
  try {
    const { data, error } = await db.rpc("email_outbox", { p_limit: limit });
    if (error || !Array.isArray(data) || data.length === 0) return 0;
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
    const from = env.SMTP_FROM ?? `${NAME} <${env.SMTP_USER}>`;
    const sent: number[] = [];
    for (const row of data as OutboxRow[]) {
      if (!row.email) {
        sent.push(row.id); // nobody to write to: close it
        continue;
      }
      try {
        const mail = renderEmail(row, env.NEXT_PUBLIC_SITE_URL);
        await transport.sendMail({ from, to: row.email, subject: mail.subject, text: mail.text, html: mail.html });
        sent.push(row.id);
      } catch (e) {
        console.error("email:", e instanceof Error ? e.message : e);
      }
    }
    if (sent.length) await db.rpc("mark_emailed", { p_ids: sent });
    return sent.length;
  } catch (e) {
    console.error("email outbox:", e instanceof Error ? e.message : e);
    return 0;
  }
}
