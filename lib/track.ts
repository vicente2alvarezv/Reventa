"use client";

/**
 * Counts a tap on a button (0013_button_clicks.sql). Sent with sendBeacon so it survives the page
 * changing right after the tap, and never blocks or breaks the button. The only id is a random
 * one this browser makes up for itself: no name, e-mail or phone.
 */
const VISITOR_KEY = "revent.visitante.v1";

function visitorId(): string {
  try {
    const saved = window.localStorage.getItem(VISITOR_KEY);
    if (saved && /^[0-9a-f-]{36}$/.test(saved)) return saved;
    const fresh = crypto.randomUUID();
    window.localStorage.setItem(VISITOR_KEY, fresh);
    return fresh;
  } catch {
    // Private mode: one id per page load (counts the tap, cannot tell repeat visits apart).
    return crypto.randomUUID();
  }
}

export function trackClick(button: string, place = "portada"): void {
  try {
    const body = JSON.stringify({
      button,
      place,
      visitor: visitorId(),
      device: window.matchMedia("(max-width: 767px)").matches ? "movil" : "escritorio",
    });
    const sent = typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/clic", new Blob([body], { type: "application/json" }));
    if (!sent) void fetch("/api/clic", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  } catch {
    /* counting must never get in the way of the button */
  }
}
