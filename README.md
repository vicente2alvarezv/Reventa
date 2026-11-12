# Revent: reventa segura de entradas

MVP de un marketplace P2P de reventa de entradas en Chile. Ver `PLAN.md` (alcance, riesgos, milestones) y `CLAUDE.md` (convenciones).

## Estado: M2 listo en código

- **M1:** home con buscador y tendencias, página de evento con precio total, indicador de precio justo, insignias y reputación, checkout de demostración, Mis entradas con QR, ofertas, billetera, sistema de diseño en `/design`, OG por evento y PWA.
- **M2:**
  - Ingreso con código de 6 dígitos por correo (`/entrar`) y perfil con consentimiento versionado.
  - Publicar con verificación real: lectura del QR, bloqueo de duplicados, lectura con IA y reglas.
  - Cola de revisión manual con métricas (`/admin/revision`).
- **Sin variables de Supabase** el sitio corre como demostración: la cuenta queda en el navegador y la IA va simulada. Para conectarlo, ver `docs/supabase.md`.
- Pagos siempre simulados hasta resolver R1 (Mercado Pago).

## Comandos
```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build && pnpm start
pnpm test         # Vitest: precios, tope, ofertas, verificación, QR y huellas, seed.sql
pnpm e2e          # Playwright + axe (requiere build y Chrome)
pnpm db:check     # aplica todas las migraciones en Postgres embebido y prueba topes, RLS, permisos y seed
node scripts/compare-desktop.mjs   # compara capturas de computador: producción vs build local (puerto 3100)
```
