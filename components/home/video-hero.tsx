"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMotion } from "@/components/home/motion";

export interface HeroSlide {
  /** Small label above the title. */
  label: string;
  title: string;
  cta: { text: string; href: string };
  /** Muted, looping background clip. */
  video: string;
}

const SLIDE_MS = 7000;

/**
 * Full-screen video carousel: one clip per slide, muted and looping, auto-advancing
 * with a progress ring on the active dot. Pausable (WCAG 2.2.2) and swipeable.
 * Only the active clip plays; the others stay paused to save data.
 */
export function VideoHero({ slides }: { slides: HeroSlide[] }) {
  const { paused, toggle } = useMotion();
  const [index, setIndex] = useState(0);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);
  const start = useRef<{ x: number; y: number } | null>(null);

  // Auto-advance; a manual change restarts the full interval.
  useEffect(() => {
    if (paused || slides.length < 2) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % slides.length), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [paused, index, slides.length]);

  // Play only the visible clip.
  useEffect(() => {
    videos.current.forEach((v, i) => {
      if (!v) return;
      if (i === index && !paused) {
        v.play().catch(() => {});
      } else {
        v.pause();
      }
    });
  }, [index, paused]);

  const go = (step: 1 | -1) => setIndex((i) => (i + step + slides.length) % slides.length);

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Destacados"
      className="hero-fondo relative h-[calc(100svh-6.5rem-var(--barra-movil)-var(--cabecera-extra))] min-h-[30rem] touch-pan-y select-none overflow-hidden bg-[#05061a] text-blanco sm:h-[calc(100svh-7rem-var(--barra-movil)-var(--cabecera-extra))]"
      onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(dx < 0 ? 1 : -1);
      }}
      onPointerCancel={() => (start.current = null)}
    >
      {slides.map((s, i) => (
        <div
          key={s.video}
          role="group"
          aria-roledescription="diapositiva"
          aria-label={`${i + 1} de ${slides.length}: ${s.label}`}
          aria-hidden={i !== index}
          inert={i !== index}
          className={`absolute inset-0 transition-opacity duration-700 ease-(--ease-salida) ${i === index ? "opacity-100" : "opacity-0"}`}
        >
          <video
            ref={(el) => {
              videos.current[i] = el;
            }}
            src={s.video}
            muted
            loop
            playsInline
            autoPlay={i === 0}
            preload={i === 0 ? "auto" : "metadata"}
            className="absolute inset-0 size-full object-cover"
          />
          {/* Darkens the bottom so the text stays readable over any frame. */}
          <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(5_6_26/0.85),rgb(5_6_26/0.2)_45%,rgb(5_6_26/0.35))]" />
          <div className="absolute inset-x-0 bottom-24 px-4 text-center sm:bottom-28">
            <p key={`l-${index}`} className={`text-sm font-semibold sm:text-base ${i === index ? "entra" : ""}`}>
              {s.label}
            </p>
            <h2
              key={`t-${index}`}
              className={`display mx-auto mt-2 max-w-[18ch] text-[2.2rem] uppercase leading-[0.95] sm:text-6xl lg:text-7xl ${i === index ? "entra" : ""}`}
              style={{ animationDelay: "80ms" }}
            >
              {s.title}
            </h2>
            <Link
              href={s.cta.href}
              draggable={false}
              className="group mt-6 inline-flex min-h-11 items-center gap-3 text-sm font-bold uppercase tracking-wide"
            >
              {s.cta.text}
              <span className="grid size-10 place-items-center rounded-full border border-white/60 transition-colors group-hover:border-rosa group-hover:bg-rosa group-hover:text-ultramar">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="m5 2 5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </Link>
          </div>
        </div>
      ))}

      {/* Dots: the active one is a ring that fills while the slide plays. */}
      <div className="absolute inset-x-0 bottom-7 flex justify-center gap-1 max-md:bottom-5 max-md:gap-0" role="group" aria-label="Elegir video">
        {slides.map((s, i) => (
          <button
            key={s.video}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={s.label}
            aria-current={i === index ? "true" : undefined}
            className="grid size-8 place-items-center max-md:size-11"
          >
            {i === index ? (
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" className="-rotate-90">
                <circle cx="11" cy="11" r="9" fill="none" stroke="rgb(255 255 255 / 0.35)" strokeWidth="2" />
                <circle
                  key={`${index}-${paused}`}
                  cx="11"
                  cy="11"
                  r="9"
                  fill="none"
                  stroke="var(--rosa)"
                  strokeWidth="2"
                  pathLength={100}
                  strokeDasharray="100"
                  className={paused ? "" : "anillo"}
                  style={{ strokeDashoffset: paused ? 0 : undefined, ["--dur" as string]: `${SLIDE_MS}ms` }}
                />
              </svg>
            ) : (
              <span className="block size-1.5 rounded-full bg-white/60" />
            )}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={toggle}
        aria-pressed={paused}
        aria-label={paused ? "Reanudar videos" : "Pausar videos"}
        className="absolute bottom-6 right-4 grid size-10 place-items-center rounded-full border border-white/60 hover:border-white max-md:bottom-5 max-md:size-11 sm:right-6"
      >
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 14 14" fill="currentColor">
          {paused ? <path d="M3 1.5v11l9-5.5z" /> : <path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" />}
        </svg>
      </button>
    </section>
  );
}
