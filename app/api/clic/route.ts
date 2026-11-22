import { z } from "zod";
import { publicClient } from "@/lib/db/server";
import { allow } from "@/lib/rate-limit";

const Click = z.object({
  button: z.string().regex(/^[a-z0-9-]{3,60}$/),
  place: z.string().regex(/^[a-z0-9-]{2,30}$/).default("portada"),
  visitor: z.string().uuid(),
  device: z.enum(["movil", "escritorio"]),
});

/** One tap on a counted button (lib/track.ts). Always answers 204: the page never waits on it. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 500) return new Response(null, { status: 204 });
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 204 });
  }
  const parsed = Click.safeParse(data);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const sb = publicClient();
  if (parsed.success && sb && allow(`clic:${ip}`, 120, 60 * 60_000)) {
    const { error } = await sb.rpc("track_click", { p_button: parsed.data.button, p_place: parsed.data.place, p_visitor: parsed.data.visitor, p_device: parsed.data.device });
    if (error) console.error("track_click:", error.message);
  }
  return new Response(null, { status: 204 });
}
