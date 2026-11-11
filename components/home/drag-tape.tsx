"use client";

import { useEffect, useRef, type ReactNode } from "react";

const AUTO_SPEED = 38; // px/s when nobody touches it
const DRAG_THRESHOLD = 6; // px before a press becomes a drag (so taps still open links)

/**
 * Infinite poster tape that always moves, and that you can grab with a finger
 * or the mouse: it follows the pointer 1:1 and keeps the release momentum,
 * then eases back to its cruising speed. `children` must contain the list twice.
 */
export function DragTape({ children, label }: { children: ReactNode; label: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const vp = viewport.current;
    const tr = track.current;
    if (!vp || !tr) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let half = tr.scrollWidth / 2;
    let offset = 0;
    let velocity = reduced ? 0 : AUTO_SPEED;
    let target = reduced ? 0 : AUTO_SPEED;
    let dragging = false;
    let pressed = false;
    let moved = 0;
    let lastX = 0;
    let lastT = 0;
    let suppressClick = false;
    let raf = 0;
    let prev = performance.now();

    const ro = new ResizeObserver(() => (half = tr.scrollWidth / 2));
    ro.observe(tr);

    const frame = (now: number) => {
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      if (!dragging) {
        // Ease velocity toward the cruising speed (momentum fades out smoothly).
        velocity += (target - velocity) * (1 - Math.exp(-dt * 2.2));
        offset += velocity * dt;
      }
      if (half > 0) offset = ((offset % half) + half) % half;
      tr.style.transform = `translate3d(${-offset}px,0,0)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pressed = true;
      moved = 0;
      lastX = e.clientX;
      lastT = performance.now();
    };
    const move = (e: PointerEvent) => {
      if (!pressed) return;
      const now = performance.now();
      const dx = e.clientX - lastX;
      moved += Math.abs(dx);
      if (!dragging && moved > DRAG_THRESHOLD) {
        dragging = true;
        suppressClick = true;
        vp.setPointerCapture(e.pointerId);
      }
      if (dragging) {
        offset -= dx;
        const dt = Math.max((now - lastT) / 1000, 0.001);
        velocity = velocity * 0.6 + (-dx / dt) * 0.4; // smoothed px/s for the release fling
      }
      lastX = e.clientX;
      lastT = now;
    };
    const up = (e: PointerEvent) => {
      pressed = false;
      if (dragging) {
        dragging = false;
        if (vp.hasPointerCapture(e.pointerId)) vp.releasePointerCapture(e.pointerId);
        velocity = Math.max(-2500, Math.min(2500, velocity));
      }
    };
    const click = (e: MouseEvent) => {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
        suppressClick = false;
      }
    };
    // Mouse hover or keyboard focus slows it to a stop so links can be read and reached.
    const hold = () => (target = 0);
    const release = () => (target = reduced ? 0 : AUTO_SPEED);
    const enter = (e: PointerEvent) => e.pointerType === "mouse" && hold();
    const leave = (e: PointerEvent) => e.pointerType === "mouse" && release();
    const focusOut = (e: FocusEvent) => !vp.contains(e.relatedTarget as Node) && release();

    vp.addEventListener("pointerdown", down);
    vp.addEventListener("pointermove", move);
    vp.addEventListener("pointerup", up);
    vp.addEventListener("pointercancel", up);
    vp.addEventListener("click", click, true);
    vp.addEventListener("pointerenter", enter);
    vp.addEventListener("pointerleave", leave);
    vp.addEventListener("focusin", hold);
    vp.addEventListener("focusout", focusOut);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      vp.removeEventListener("pointerdown", down);
      vp.removeEventListener("pointermove", move);
      vp.removeEventListener("pointerup", up);
      vp.removeEventListener("pointercancel", up);
      vp.removeEventListener("click", click, true);
      vp.removeEventListener("pointerenter", enter);
      vp.removeEventListener("pointerleave", leave);
      vp.removeEventListener("focusin", hold);
      vp.removeEventListener("focusout", focusOut);
    };
  }, []);

  return (
    <div
      ref={viewport}
      role="region"
      aria-label={label}
      className="cursor-grab touch-pan-y select-none overflow-hidden pb-7 pt-3 active:cursor-grabbing [&_a]:[-webkit-user-drag:none]"
    >
      <div ref={track} className="flex w-max will-change-transform">
        {children}
      </div>
    </div>
  );
}
