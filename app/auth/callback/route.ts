import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/config";
import { userClient } from "@/lib/db/server";

/** OAuth (Google) and email-link landing: exchanges the one-time code for a session cookie. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  const sb = await userClient();
  if (code && sb) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL(`/entrar?error=1&next=${encodeURIComponent(next)}`, url.origin));
}
