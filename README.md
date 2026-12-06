# Revent: reventa segura de entradas

**[Abrir Revent →](https://reventa-red.vercel.app)**

MVP de un emprendimiento que nació como proyecto universitario y que hoy estamos conversando para llevar adelante. Revent es un marketplace P2P para revender entradas en Chile sin miedo a estafas:

- **La plata queda retenida** hasta que el comprador entra al evento. Si la entrada no funciona, se devuelve el 100%.
- **Cada entrada se verifica antes de publicarse:** lectura del QR, bloqueo de duplicados, lectura con IA y reglas, más una cola de revisión manual.
- **Precio total desde el principio**, con indicador de precio justo, tope de precio y reputación de quien vende.

Ver `PLAN.md` (alcance, riesgos, milestones) y `CLAUDE.md` (convenciones).

## Estado

- **M1 a M5 publicados:** buscador y tendencias, página de evento, publicación con verificación, checkout con pago retenido, ofertas, Mis entradas con QR (también sin internet), panel de organizador y administración con disputas y reembolsos.
- **Los pagos todavía son de prueba:** no se cobra dinero real mientras se define la pasarela (riesgo R1 en `PLAN.md`), y la reemisión de entradas es simulada (R2).
- **Sin variables de Supabase** el sitio corre como demostración: la cuenta queda en el navegador y la IA va simulada. Para conectarlo, ver `docs/supabase.md`; para operarlo, `docs/operacion.md`.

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
