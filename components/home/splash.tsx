"use client";

import { useEffect, useState } from "react";
import { BRAND } from "@/lib/brand";

/** Survives client-side navigation, resets on a full page load. */
let splashShown = false;

/** Ticket mark from the app icon, drawn in white with the pink check. */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={className}>
      <path d="M8 16h48v11a5 5 0 0 0 0 10v11H8V37a5 5 0 0 0 0-10z" fill="#fff" />
      <path d="m23 32 6 6 12-13" fill="none" stroke="var(--rosa)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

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
      <div className="telon-marca flex flex-col items-center gap-3 text-blanco">
        <BrandMark className="size-16 sm:size-20" />
        <span className="display text-[2rem] tracking-[-0.02em] sm:text-[2.6rem]">{BRAND.name}</span>
      </div>
    </div>
  );
}
