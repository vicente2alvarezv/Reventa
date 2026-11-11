"use client";

import { useSyncExternalStore } from "react";

/** What the current phone/browser is, read once on the client (null on the server). */
export interface DeviceInfo {
  /** Name of the social app whose built-in browser we are in, if any. */
  inApp: "Instagram" | "Facebook" | "TikTok" | "LinkedIn" | null;
  ios: boolean;
  android: boolean;
  /** Real Safari on iPhone/iPad (the only browser that can add to Home Screen with push). */
  iosSafari: boolean;
  /** Already opened as an installed app from the Home Screen. */
  standalone: boolean;
}

export function detectDevice(ua: string, standalone: boolean): DeviceInfo {
  const inApp = /Instagram/i.test(ua)
    ? "Instagram"
    : /FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)
      ? "Facebook"
      : /musical_ly|TikTok|BytedanceWebview/i.test(ua)
        ? "TikTok"
        : /LinkedInApp/i.test(ua)
          ? "LinkedIn"
          : null;
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const android = /Android/i.test(ua);
  const iosSafari = ios && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua) && !inApp;
  return { inApp, ios, android, iosSafari, standalone };
}

let cached: DeviceInfo | null = null;
function snapshot(): DeviceInfo {
  if (!cached) {
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    cached = detectDevice(navigator.userAgent, !!standalone);
  }
  return cached;
}
const noop = () => () => {};

/** Device info on the client; null during SSR and hydration so markup matches. */
export function useDevice(): DeviceInfo | null {
  return useSyncExternalStore(noop, snapshot, () => null);
}
