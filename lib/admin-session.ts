import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/config";
import { currentUser, userClient } from "@/lib/db/server";

export type AdminSession = { kind: "demo" } | { kind: "anon" } | { kind: "denied" } | { kind: "ok"; sb: SupabaseClient };

/** Who is asking for an admin page. The SQL functions check the role again on every call. */
export async function adminSession(): Promise<AdminSession> {
  if (!isSupabaseConfigured()) return { kind: "demo" };
  const user = await currentUser();
  if (!user) return { kind: "anon" };
  if (!user.isAdmin) return { kind: "denied" };
  const sb = await userClient();
  return sb ? { kind: "ok", sb } : { kind: "denied" };
}

export const ADMIN_GATE: Record<"demo" | "anon" | "denied", string> = {
  demo: "Este panel funciona con cuentas reales. En la demostración local no hay datos que administrar.",
  anon: "Entra con tu cuenta de administración para ver este panel.",
  denied: "Tu cuenta no tiene permiso de administración.",
};
