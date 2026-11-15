# Operar Revent (M3–M5)

## Variables en Vercel (Settings → Environment Variables)

| Variable | Para qué | Si falta |
|---|---|---|
| `CRON_SECRET` | Texto largo al azar. Protege `/api/cron/tareas` (Vercel Cron, una vez al día) | Las tareas corren igual cada 5 min con `pg_cron` y al abrir Mis entradas |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Correos de aviso (oferta, venta, entrada lista, lista de espera). Con Gmail: `smtp.gmail.com`, `465`, la cuenta y su contraseña de aplicación | No se manda ningún correo; los avisos siguen en Mi perfil |
| `AI_MODE=claude` + `ANTHROPIC_API_KEY` | Verificación de entradas con visión y asistente de ayuda redactado por IA | Verificación simulada y asistente con respuestas de las preguntas frecuentes |
| `PAYMENTS_PROVIDER` | Solo `mock` existe: no se cobra dinero real | — |

## Accesos

- **Administración** (`/admin`): la cuenta necesita `app_metadata.role = "admin"` en Supabase → Authentication → Users → la persona → *Raw app meta data*: `{"role":"admin"}`. Tiene que cerrar sesión y volver a entrar.
- **Productoras** (`/organizador`): un admin da acceso en `/admin/productoras` con el correo de la persona (debe haber entrado al sitio una vez). Roles: Responsable, Operaciones (cambian el tope) y Puerta (solo ve titulares).

## Qué hace cada pieza

- **Compra** de una entrada real: `create_order` reserva 10 min → el proveedor de pago (hoy de prueba) avisa → `transition_escrow` la deja retenida → aliados: reemisión; no aliados: el vendedor marca "Ya le transferí" → se libera 24 h después del evento (`run_jobs`).
- **Reclamo**: el comprador lo abre en Mis entradas; se resuelve en `/admin/disputas` (reembolsar o liberar, con motivo). Un reembolso suma un reclamo al perfil público del vendedor.
- **Chat** por compra: oculta teléfonos, correos, enlaces y usuarios. El admin ve el original solo dentro de un reclamo.
- **Lista de espera**: avisa (una vez por hora como máximo) cuando se publica una entrada del evento.
- **Exportaciones**: ventas en `/admin` y titulares por evento en `/organizador`, en CSV. Cada una queda en el registro de auditoría.