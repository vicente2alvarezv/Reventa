import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BRAND } from "@/lib/brand";
import { getEventBySlug, getEventSlugs } from "@/lib/data/repo";
import { formatCLP, priceBreakdown } from "@/lib/domain/pricing";
import { longDate } from "@/lib/format";

export const alt = "Entradas de reventa verificadas";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export async function generateStaticParams() {
  return (await getEventSlugs()).map((slug) => ({ slug }));
}

const bold = readFile(join(process.cwd(), "assets/plus-jakarta-sans-800.woff"));
const medium = readFile(join(process.cwd(), "assets/plus-jakarta-sans-500.woff"));

/** Share card for WhatsApp/Instagram: event, total-from price and the guarantee in one line. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  const from = event?.fromPrice ? priceBreakdown(event.fromPrice).total : null;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#3b2fb8", backgroundImage: "linear-gradient(128deg, #1f3bd6 0%, #3b2fb8 30%, #6424a6 60%, #8a1552 100%)", color: "#fff", padding: "64px 72px", fontFamily: "Plus Jakarta Sans" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {/* Logo "Perforación" (same shape as components/logo.tsx, drawn with boxes for the OG renderer) */}
          <div aria-label={BRAND.name} style={{ position: "relative", display: "flex", height: 66, borderRadius: 10, backgroundImage: "linear-gradient(180deg, #ffffff 0%, #eef0f9 40%, #c9cee3 62%, #f4f5fb 100%)", color: "#141a6e", fontSize: 44, fontWeight: 800, letterSpacing: -1.5 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 80, backgroundImage: "linear-gradient(120deg, rgba(31,59,214,0.16), rgba(100,36,166,0.13) 55%, rgba(138,21,82,0.16))" }}>
              <span style={{ backgroundImage: "linear-gradient(120deg, #1f3bd6, #6424a6 55%, #8a1552)", backgroundClip: "text", color: "transparent" }}>Re</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", padding: "0 18px 0 16px", borderLeft: "3px dashed rgba(20,26,110,0.42)", margin: "12px 0", lineHeight: 1 }}>vent</div>
            <div style={{ position: "absolute", left: 71, top: -9, width: 18, height: 18, borderRadius: 9, background: "#2a3ac8" }} />
            <div style={{ position: "absolute", left: 71, bottom: -9, width: 18, height: 18, borderRadius: 9, background: "#3b2fb8" }} />
          </div>
          <div style={{ display: "flex", backgroundImage: "linear-gradient(180deg, #ffffff 0%, #eef0f9 40%, #c9cee3 62%, #f4f5fb 100%)", color: "#141a6e", borderRadius: 999, padding: "10px 24px", fontSize: 28, fontWeight: 800 }}>
            {event?.allied ? "Reemisión oficial" : "Pago protegido"}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
          <div style={{ fontSize: event && event.name.length > 28 ? 76 : 96, fontWeight: 800, lineHeight: 1, letterSpacing: -2 }}>
            {event?.name ?? "Entradas de reventa"}
          </div>
          <div style={{ fontSize: 32, fontWeight: 500, marginTop: 20, color: "rgba(255,255,255,.8)" }}>
            {event ? `${event.venue}, ${longDate(event.startsAt)}` : ""}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 44, borderTop: "3px dashed rgba(255,255,255,.35)", paddingTop: 28 }}>
          <div style={{ fontSize: 30, fontWeight: 500, color: "rgba(255,255,255,.8)" }}>Tu pago queda retenido hasta que entras</div>
          <div style={{ fontSize: 52, fontWeight: 800 }}>{from ? `Desde ${formatCLP(from)}` : ""}</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Plus Jakarta Sans", data: await bold, weight: 800, style: "normal" },
        { name: "Plus Jakarta Sans", data: await medium, weight: 500, style: "normal" },
      ],
    },
  );
}
