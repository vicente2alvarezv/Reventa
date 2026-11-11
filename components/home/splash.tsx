"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";

/** Survives client-side navigation, resets on a full page load. */
let splashShown = false;

/**
 * Opening screen: the chrome logo alone on liquid metal for ~2.5 s,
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
      className="telon metal pointer-events-none fixed inset-0 z-[60] grid place-items-center"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setVisible(false);
      }}
    >
      <div className="telon-marca">
        <Logo id="marca-telon" animated className="text-[3.2rem] sm:text-[4.6rem]" />
      </div>
    </div>
  );
}
