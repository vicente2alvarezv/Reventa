"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";

/** Survives client-side navigation, resets on a full page load. */
let splashShown = false;

/**
 * Opening screen, like a car-maker landing: the brand alone on black for ~2 s,
 * then it fades into the video hero. Server-rendered so nothing flashes before it,
 * shown once per page load, and skipped instantly with prefers-reduced-motion.
 */
export function Splash() {
  const [visible, setVisible] = useState(() => !splashShown);
  useEffect(() => {
    splashShown = true;
  }, []);
  if (!visible) return null;
  return (
    <div
      aria-hidden="true"
      className="telon pointer-events-none fixed inset-0 z-[60] grid place-items-center bg-[#05061a]"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setVisible(false);
      }}
    >
      <div className="telon-marca">
        <Logo className="text-[2.6rem] sm:text-[3.6rem]" />
      </div>
    </div>
  );
}
