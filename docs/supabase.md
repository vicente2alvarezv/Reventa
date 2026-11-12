# Conectar Supabase y la verificación con IA (M2)

Sin estas variables el sitio sigue funcionando como la demo: la cuenta y las publicaciones quedan solo en el navegador. Ya tiene la verificación real del archivo (QR, duplicados y reglas), pero la lectura con IA corre simulada. Con ellas, las cuentas, las publicaciones y la cola de revisión pasan a ser reales. Toma unos 20 minutos.

## Camino corto (se puede hacer desde el celular)

1. **Vercel:** abre el proyecto Reventa → **Storage** → **Create Database** → **Supabase**. Elige la región São Paulo (gru1) y conéctalo a los ambientes Production y Preview. La integración crea el proyecto Supabase y las variables (`NEXT_PUBLIC_SUPABASE_URL`, la anon key, `SUPABASE_SERVICE_ROLE_KEY` y `POSTGRES_URL_NON_POOLING`). Nadie tiene que copiar claves.
2. **Vercel:** Deployments → último → **Redeploy**. Antes de construir, `scripts/migrate.mjs` crea todas las tablas y carga el catálogo. Si algo falla, el build falla y el sitio sigue con la versión anterior.
3. **Supabase** (el botón "Open in Supabase" desde Vercel Storage):
   - Authentication → URL Configuration → *Site URL* `https://reventa-red.vercel.app` y *Redirect URLs* `https://reventa-red.vercel.app/auth/callback`.
   - Authentication → Emails → Templates: en **Magic Link** y en **Confirm signup** agrega una línea con el código `{{ .Token }}` (abajo hay un ejemplo). El enlace del correo también funciona.
4. Entra en `/entrar` con tu correo y luego date acceso de revisor (punto 5).

Los pasos 1–4 de abajo son el camino manual, sin la integración.

## 1. Crear el proyecto

1. En [supabase.com](https://supabase.com) crea un proyecto en la región **South America (São Paulo)**, la más cercana a Chile.
2. En **Project Settings → API** copia la URL, la *publishable key* y la *service role key*.

## 2. Crear las tablas

En **SQL Editor** ejecuta, en este orden, el contenido de:

1. `supabase/migrations/0001_catalog.sql`
2. `supabase/migrations/0002_categories_regulated.sql`
3. `supabase/migrations/0003_listing_integrity.sql`
4. `supabase/migrations/0004_accounts_verification.sql`
5. `supabase/seed.sql`: el catálogo de eventos. Se puede ejecutar de nuevo sin duplicar nada.

Con la CLI de Supabase sirve `supabase db push` seguido de `psql "$DATABASE_URL" -f supabase/seed.sql`.

Antes de subir cualquier cambio de SQL, `pnpm db:check` aplica todas las migraciones en un Postgres embebido y prueba los topes, los permisos (RLS) y el seed.

## 3. Ingreso con código de 6 dígitos

En **Authentication → Sign In / Providers → Email**:

- Deja activado *Email* y **desactiva "Confirm email"**: el código ya confirma el correo.
- En **Authentication → Emails → Templates → Magic Link** reemplaza el cuerpo por un mensaje que muestre `{{ .Token }}`, por ejemplo:

  ```html
  <h2>Tu código para entrar a Revent</h2>
  <p style="font-size:28px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
  <p>Vence en 10 minutos. Si no lo pediste, ignora este correo.</p>
  ```

- En **Authentication → Providers → Email**, *Email OTP Length* = 6 y *Email OTP Expiration* = 600.
- Para producción configura un SMTP propio (**Authentication → Emails → SMTP Settings**, por ejemplo Resend o Postmark). El SMTP incluido en Supabase solo envía unos pocos correos por hora.
- En **Authentication → URL Configuration** agrega `https://reventa-red.vercel.app/auth/callback` (y `http://localhost:3000/auth/callback`) a *Redirect URLs*.

Google es opcional. Actívalo en **Providers → Google** y pon `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true`. Dentro de Instagram y TikTok el botón se oculta solo, porque Google bloquea el ingreso ahí.

El SMS también es opcional. Configura Twilio u otro proveedor en **Providers → Phone** y pon `NEXT_PUBLIC_SMS_ENABLED=true`. Desde ese momento, publicar exige verificar el celular con un código.

## 4. Variables en Vercel

En **Vercel → Settings → Environment Variables** agrega las de `.env.example`:

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key (**solo servidor**) |
| `AI_MODE` | `mock` para empezar; `claude` cuando tengas la clave |
| `ANTHROPIC_API_KEY` | clave de la Claude API (console.anthropic.com) |

Vuelve a desplegar (Deployments → Redeploy) para que tomen efecto.

## 5. Darte acceso a la cola de revisión

Primero entra al sitio una vez con tu correo. Después, en el SQL Editor:

```sql
update auth.users
   set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'
 where email = 'tu-correo@ejemplo.cl';
```

Sal y vuelve a entrar. En Mi perfil aparece el enlace **Cola de revisión** (`/admin/revision`).

## Cómo funciona la verificación

1. **En el celular:** la foto o el PDF se convierte en una imagen JPG liviana (máximo 1600 px). Así sube rápido en 4G y se le borra la ubicación que traen las fotos.
2. **En el servidor** (`lib/verification/`):
   - Se lee el código QR y se calcula su huella (SHA-256) y la huella de la imagen.
   - Se buscan duplicados: el mismo código ya publicado se bloquea siempre. Una imagen casi igual a otra ya publicada solo cuenta cuando no se puede leer el QR, que es el truco de recortar o tapar el código de un pantallazo ya vendido.
   - Claude lee el evento, la fecha, el precio y las señales de edición. Con `AI_MODE=mock` esta lectura es simulada.
3. **Reglas** (`lib/domain/verification.ts`, con pruebas en `tests/unit/verification.test.ts`):
   - Se rechaza: un duplicado, un archivo que no es una entrada, o un evento o una fecha que claramente no calzan.
   - Va a revisión manual: señales de edición, un QR ilegible, haber declarado un precio pagado mucho mayor que el impreso, poca claridad, una imagen chica, o que la IA no esté disponible.
   - Si no aparece nada de eso, se publica sola.
4. Si una persona aprueba o rechaza en la cola, su decisión queda guardada junto a la de la máquina. Esa diferencia es la métrica de falsos positivos de H4, y se ve en la cola junto con el tiempo promedio de revisión.

**Con `AI_MODE=claude`:**

- Cada entrada se lee con Claude Opus 5.5 (visión, salida estructurada validada con Zod).
- Si Claude no responde a tiempo o se niega, la entrada va a revisión manual, nunca a aprobación.
- El texto dentro de la imagen se trata como dato, no como instrucción.
- No se activó el respaldo automático a otro modelo cuando Claude se niega, porque mandar a revisión es la opción más segura.

**Datos:**

- El archivo queda en Storage privado (`entradas/<usuario>/<entrada>`).
- La cola de revisión lo muestra con enlaces firmados que vencen en 10 minutos.
- Nadie más puede leerlo: lo prueba `pnpm db:check`.
