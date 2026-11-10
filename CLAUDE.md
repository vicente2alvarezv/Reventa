# CLAUDE.md — convenciones del proyecto

@AGENTS.md

## Producto
Marketplace P2P de reventa segura de entradas en Chile. Fuente de verdad del alcance: `PLAN.md`. Marca en código: constante `BRAND` en `lib/brand.ts` (placeholder `Revende`).

## Idioma
- UI y microcopy: español de Chile, tuteo, cercano y claro. Sin anglicismos innecesarios ("entrada", no "ticket", en la UI).
- Código, nombres de variables y commits: inglés. Comentarios: inglés breve.
- Montos siempre en CLP enteros (`number` entero, formateo con `Intl.NumberFormat('es-CL')`).

## Stack
Next.js App Router + TypeScript `strict` · Tailwind + shadcn/ui (re-tematizado con tokens propios) · Supabase (Postgres, Auth, Storage, RLS) · Zod · Vitest · Playwright · Vercel.

## Estructura
```
app/                 rutas (RSC por defecto; "use client" solo si hay interacción)
components/          UI; components/ui = shadcn re-tematizado
lib/domain/          lógica pura: pricing, escrow, verification, antibypass (sin Next/Supabase)
lib/integrations/    payment/ (PaymentProvider), issuers/ (TicketIssuerAdapter), ai/
lib/db/              cliente Supabase, queries tipadas
supabase/migrations/ SQL versionado (RLS en CADA tabla nueva, en la misma migración)
design/              documentación del sistema de diseño
tests/unit, tests/e2e
```

## Reglas
- Toda entrada externa (forms, webhooks, respuestas de IA) se valida con Zod.
- Ninguna tabla sin RLS. Ningún secreto en el cliente (`NEXT_PUBLIC_` solo para lo público).
- Las transiciones de escrow pasan **solo** por `transition_escrow()`; nunca UPDATE directo al estado.
- Webhooks idempotentes vía `webhook_events`.
- Integraciones externas siempre detrás de su interfaz, con implementación `Mock` como default (`PAYMENTS_PROVIDER=mock`, `ISSUER_ADAPTER=mock`, `AI_MODE=mock`).
- No inventar APIs de terceros: los stubs lanzan `NotImplementedError` con un comentario del contrato esperado.
- Precio total (entrada + tarifa) es el número principal en toda pantalla con precio.
- Datos sensibles (RUT, documentos) cifrados; nunca en logs ni analítica.
- Accesibilidad: foco visible, labels, contraste AA, `prefers-reduced-motion`.
- Cada evento de analítica se declara en `lib/analytics/events.ts` (tipado).

## Flujo de trabajo
- Milestones verticales según `PLAN.md`. Al cerrar cada uno: `pnpm lint && pnpm typecheck && pnpm test && pnpm e2e`, revisión visual a 375 px y 1440 px, capturas y lista de pendientes.
- Commits pequeños, en inglés, formato convencional (`feat:`, `fix:`, `test:`…).
- TODOs nunca silenciosos: se anotan en `PLAN.md §12`.
- Textos legales con banner "Borrador — pendiente de revisión de abogado".
