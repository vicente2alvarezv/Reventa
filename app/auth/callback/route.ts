import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/config";
import { userClient } from "@/lib/db/server";

/**
 * Landing for email links and OAuth. Handles the three shapes Supabase can send:
 *   ?code=…                    PKCE (OAuth, or an email link opened in the same browser that asked for it)
 *   ?token_hash=…&type=…       email link from a custom template; works in any browser
 *   ?error=…&error_code=…      Supabase rejected the link (expired, already used…)
 * On failure it returns to /entrar with a reason the form can explain.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const back = (reason: string) => NextResponse.redirect(new URL(`/entrar?error=${reason}&next=${encodeURIComponent(next)}`, url.origin));

  const errorCode = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (errorCode) return back(errorCode === "otp_expired" ? "expirado" : "rechazado");

  const sb = await userClient();
  if (!sb) return back("rechazado");

  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  if (tokenHash && type) {
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
    return error ? back("expirado") : NextResponse.redirect(new URL(next, url.origin));
  }

  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    // The link was opened in a different browser (e.g. Gmail's) than the one that asked for it.
    return back("otro-navegador");
  }
  return back("rechazado");
}
