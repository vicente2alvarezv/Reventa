import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, publicConfig } from "@/lib/config";

/**
 * Keeps the Supabase session cookie fresh on pages that use the account. Only an optimistic
 * refresh: every Server Action and admin page re-checks the user itself (lib/db/server.ts).
 * Without Supabase configured (the local demo) it does nothing.
 */
export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured()) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(publicConfig.supabaseUrl, publicConfig.supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  matcher: ["/entrar", "/mi-perfil/:path*", "/vender/:path*", "/mis-entradas/:path*", "/comprar/:path*", "/admin/:path*", "/organizador/:path*", "/auth/:path*"],
};
