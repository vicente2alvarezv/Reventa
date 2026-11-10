# Revende (nombre provisorio): reventa segura de entradas

MVP de un marketplace P2P de reventa de entradas en Chile. Ver `PLAN.md` (alcance, riesgos, milestones) y `CLAUDE.md` (convenciones).

## Estado: M1 listo
Home con buscador y tendencias, búsqueda sin tildes, página de evento con precio total, indicador de precio justo, insignias y reputación, vista previa del checkout (registro calma), sistema de diseño en `/design`, imagen Open Graph por evento, manifest PWA. Datos semilla ficticios; sin pagos.

## Comandos
```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build && pnpm start
pnpm test         # Vitest: precios, tope, semillas
pnpm e2e          # Playwright + axe (requiere build y Chrome)
pnpm db:check     # aplica la migración en Postgres embebido y prueba tope + RLS
```
