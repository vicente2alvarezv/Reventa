# PLAN.md — MVP plataforma de reventa segura de entradas (Chile)

> Estado: M2 hecho en código (12-nov-2026); falta conectar un proyecto Supabase real (ver `docs/supabase.md`) · Nombre de marca: **Revent** (constante `BRAND` en `lib/brand.ts`, se cambia en un solo lugar).

---

## 0. Antes de partir: 4 riesgos que cambian el diseño

### R1 — Mercado Pago Split 1:1 **no es un escrow** (riesgo alto)
Lo verifiqué en la documentación de Mercado Pago Chile:
- En Split 1:1 el pago cae **directo en la cuenta MP del vendedor** (vía OAuth); la plataforma solo cobra `marketplace_fee` (Checkout Pro) o `application_fee` (Checkout API).
- La comisión de MP se descuenta del monto del vendedor, y en reembolsos el marketplace **no puede devolver el total si el vendedor no tiene saldo**: la plataforma devuelve su parte y el resto queda a cargo del vendedor.
- La liberación del dinero depende de la configuración de plazos de la cuenta del vendedor, no de una orden nuestra.

**Consecuencia:** con Split 1:1 "puro" no podemos garantizar "el vendedor cobra recién cuando entraste". La promesa central del producto quedaría sin respaldo.

**Propuesta (la más segura):**
1. El dominio de escrow se modela igual (máquina de estados propia, ver §4) detrás de una interfaz `PaymentProvider` con `createCharge / hold / release / refund`, y en M1–M3 corre con **`MockPaymentProvider`** (sandbox completo, sin credenciales).
2. **Antes de M3 real**: consulta comercial a Mercado Pago por *pagos con liberación diferida/controlada por el marketplace* (en otros países existe `money_release_date` en pagos avanzados; **no confirmé disponibilidad en Chile**) y en paralelo a otra pasarela con producto de custodia. No invento APIs: queda como contrato.
3. Si ninguna pasarela permite retener hasta el evento, plan B honesto: **liberación al reemitir** (retención de horas/días, no meses) + garantía cubierta por la plataforma con un fondo de reserva sobre la tarifa. El microcopy se ajusta a lo que realmente podemos cumplir.
4. Nunca recibimos fondos de terceros en cuentas propias: custodiar plata ajena en Chile puede caer bajo regulación CMF (Ley Fintec 21.521). → **revisión de abogado** antes de cualquier variante que no sea 100% de la pasarela.

### R2 — No hay APIs públicas de reemisión en ticketeras
Passline, PuntoTicket y Ticketmaster quedan como **stubs documentados** del `TicketIssuerAdapter`. Solo el `MockIssuerAdapter` funciona. Para eventos **no aliados** no podemos anular el QR original → el riesgo de QR duplicado no se elimina, solo se mitiga (huella única en plataforma + retención hasta después del ingreso + disputa). La UI distingue claramente **"Reemisión oficial"** (evento aliado) de **"Protegida por garantía"** (no aliado).

### R3 — Ley 21.719: la fecha legal sigue siendo 1-dic-2026
El proyecto de postergación (Boletín 18.623-07) avanzó: la Comisión de Constitución de la Cámara lo aprobó en general el 5-nov-2026 con nueva fecha propuesta **15-oct-2027** y pasó a Hacienda. **Aún no es ley.** Diseñamos cumpliendo desde ya (no cambia nada del plan).

### R5 — Competencia directa: Early (byearly.com)
Ticketera chilena con app social que ya ofrece reventa ("si no puedes ir, revende tu entrada de manera segura") dentro de sus propios eventos. Nuestra diferencia debe ser: reventa **multi-ticketera**, pago retenido hasta el ingreso, tope de precio y trazabilidad para el organizador. Revisar su flujo de reventa antes de M3.

### R4 — Mercado secundario con sobreprecio
El tope (precio pagado + 10% por defecto) protege la reputación, pero la legalidad de revender sobre el precio original y la responsabilidad de la plataforma como intermediaria deben ir a **revisión de abogado** (Ley 19.496 y normativa de espectáculos).

---

## 1. Arquitectura

```
                 ┌──────────── Vercel (Next.js App Router, TS estricto) ────────────┐
 Móvil / PWA ──▶ │ RSC + Server Actions │ Route Handlers (/api/webhooks/*, /og/*)    │
                 │  Zod en cada borde   │ Rate limiting (Upstash o Postgres)         │
                 └───────┬───────────────────────┬───────────────────┬──────────────┘
                         │                       │                   │
                 ┌───────▼────────┐   ┌──────────▼─────────┐  ┌──────▼──────────────┐
                 │ Supabase       │   │ Dominio (lib/)     │  │ Integraciones        │
                 │ Postgres + RLS │   │ escrow/ (FSM)      │  │ PaymentProvider      │
                 │ Auth (magic,   │   │ pricing/           │  │  ├ Mock (default)    │
                 │  Google)       │   │ verification/      │  │  ├ MercadoPago       │
                 │ Storage privado│   │ antibypass/        │  │  └ Webpay (stub)     │
                 │  (URLs firmadas)│  │ analytics/         │  │ TicketIssuerAdapter  │
                 │ pg_cron (jobs) │   └────────────────────┘  │  ├ Mock (funcional)  │
                 └────────────────┘                           │  └ Passline/PuntoT/TM│
                                                              │ Claude API (visión,  │
                                                              │  soporte)            │
                                                              └──────────────────────┘
```

**Decisiones:**
- **Lógica de dominio pura en `lib/`** (sin Next ni Supabase dentro) → testeable con Vitest.
- **Escrow = tabla de transiciones + función SQL `transition_escrow()`** que valida estado origen→destino, escribe en `audit_log` (append-only: sin UPDATE/DELETE por RLS y trigger) y es idempotente por `idempotency_key`.
- **Webhooks**: tabla `webhook_events (provider, external_id UNIQUE)` → procesar una sola vez; responder 200 rápido y procesar en cola (pg_cron / job).
- **Datos sensibles** (RUT, documentos de identidad): columnas cifradas con `pgsodium`/Vault, nunca en logs ni analítica.
- **IA**: modelo por variable de entorno (`ANTHROPIC_MODEL_VISION`, `ANTHROPIC_MODEL_SUPPORT`); modo `mock` que devuelve resultados deterministas para tests.
- **Analítica**: PostHog (o tabla propia `events` si prefieres cero terceros) + Sentry para errores.

---

## 2. Modelo de datos (resumen)

| Tabla | Campos clave | Notas |
|---|---|---|
| `profiles` | user_id, nombre, teléfono_verificado, correo_verificado, nivel_kyc (0–3), rut_cifrado, reputación, ventas_ok | 1:1 con `auth.users` |
| `organizers` | nombre, rut_empresa, revenue_share_opt_in, revenue_share_pct | revenue share **opcional** |
| `organizer_members` | organizer_id, user_id, rol (owner/ops/puerta) | |
| `events` | organizer_id?, nombre, artista, recinto, ciudad, inicio, fin, es_aliado, reventa_activa, tope_pct (default 10), reglas_nominacion (json), validacion_publico (flag) | |
| `ticket_types` | event_id, nombre (General, VIP…), precio_oficial, nominada, cupo | |
| `tickets` | event_id, ticket_type_id, owner_id, code_fingerprint (sha256), phash, archivo_path, titular_nombre, estado | **índice único parcial** sobre `code_fingerprint` donde estado activo |
| `verifications` | ticket_id, pasos (json), puntaje_riesgo, decision (aprobado/rechazado/revision), motivo, duracion_ms, revisor_id, override | métricas H4 |
| `listings` | ticket_id, seller_id, precio, precio_pagado_declarado, estado, publicada_en | estados §4 |
| `orders` | listing_id, buyer_id, precio, tarifa, tarifa_modelo (pct/fija), total, estado_escrow, ab_variant | |
| `escrow_transactions` | order_id, de, a, motivo, actor, provider_ref, idempotency_key UNIQUE | historial de la FSM |
| `reissues` | order_id, adapter, ticket_original_id, ticket_nuevo_id, estado, payload | |
| `offers` | listing_id, buyer_id, monto, tarifa, total, estado, expira_en, contraoferta_de (offer_id?), order_id? | ofertas del comprador (§5.8) |
| `reviews` | order_id UNIQUE, seller_id, buyer_id, rating 1–5, comentario (≤ 500, moderado), creado_en | solo compradores con orden `released`; 1 por orden; lectura pública |
| `disputes` | order_id, abierta_por, tipo, estado, resolución, evidencia_paths | |
| `waitlist` | event_id, ticket_type_id?, user_id, precio_max?, notificado_en | |
| `conversations` / `messages` | order_id o listing_id, texto_original (solo admin), texto_mostrado (enmascarado), flags | anti-bypass H7 |
| `checkins` | ticket_id, event_id, escaneado_en, puerta | desde adaptador o export/import |
| `fee_configs` | alcance (global/evento), modelo, pct, monto_fijo, vigente_desde | gestión de tarifas |
| `webhook_events` | provider, external_id UNIQUE, payload, procesado_en | idempotencia |
| `audit_log` | actor, acción, entidad, antes, después, hash_prev, hash | encadenado por hash = inmutable verificable |
| `consents` / `data_requests` | tipo, versión, otorgado_en / acceso-rectificación-supresión-portabilidad | Ley 21.719 |

**RLS en todas las tablas.** Regla base: cada usuario ve lo suyo; comprador y vendedor ven la orden compartida; organizador ve solo sus eventos; admin vía rol de servicio en Server Actions auditadas.

---

## 3. Precios (lógica en `lib/pricing`)

- **Precio total = precio entrada + tarifa de servicio** — es el único número grande en toda la UI, desde el listado hasta el pago. Sin cargos que aparezcan después (lección Tixel).
- Tarifa parametrizable: `pct` (10–12%) o `fija` (CLP), asignada por **A/B** (`ab_variant` por usuario, estable).
- **Tope** = `precio_pagado × (1 + tope_pct)`; organizador lo edita por evento; el formulario no deja publicar sobre el tope.
- **Indicador de precio justo** vs precio oficial: `bajo` (< 95%), `en rango` (95–110%), `sobre` (> 110%). Umbrales configurables.
- **Sugerencia** = f(precio oficial, mediana de oferta activa, días al evento, agotado sí/no) → rango sugerido con explicación en una línea.
- Vendedor ve **lo que recibe neto** (después de comisión de pasarela) antes de publicar.
- **Ofertas:** el total de una oferta se calcula con la misma función (`oferta + tarifa`) y se muestra en vivo mientras se escribe. Validación: entero CLP, ≥ 30% del precio publicado; sin máximo (decisión 10-nov). La UI separa "recibe el vendedor" de "pagas en total".
- Montos en **CLP enteros** (sin decimales), redondeo explícito y testeado.

---

## 4. Máquinas de estado

**Publicación (vendedor):**
`borrador → verificando → publicada → reservada (10 min en checkout) → vendida → reemitida → pagada`
ramas: `verificando → rechazada | revision_manual`, `publicada → retirada`.

**Oferta:**
`enviada → aceptada | rechazada | contraofertada | vencida | retirada`; `aceptada → pagada | vencida_pago`.
- El vendedor tiene **2 h** para responder (o hasta 3 h antes del evento, lo que ocurra primero); el comprador tiene **15 min** para pagar una oferta aceptada.
- Una contraoferta crea una nueva oferta enlazada (`contraoferta_de`), con los mismos plazos. Máximo 2 rondas.
- **No se cobra al ofertar.** Al aceptar, la publicación queda `reservada` para ese comprador y la oferta pasa al checkout normal (misma FSM de escrow).
- Un comprador puede tener solo 1 oferta activa por publicación y 3 activas en total; rate limit por usuario.
- Si alguien compra al precio publicado mientras hay ofertas abiertas, las ofertas vencen y se avisa a quienes ofertaron.

**Escrow (orden):**
```
pending_payment ──pago aprobado──▶ held ──reemisión OK──▶ reissued ──check-in──▶ checked_in ──▶ released
       │                            │                        │                                    
       └─expira/rechaza─▶ cancelled  └──────── disputa ───────┴──▶ disputed ──▶ refunded | released
```
- Evento **aliado**: `released` tras check-in (o fin del evento + 24 h sin disputa).
- Evento **no aliado**: no hay `reissued` real → `held` pasa a `transferred` (vendedor confirmó transferencia nominativa) y libera **fin del evento + 24 h sin disputa**.
- Jobs: expiración de reservas, liberación automática, recordatorios.
- Cada transición: validada en SQL, idempotente, auditada, emite evento de analítica.

---

## 5. Flujos

1. **Comprar (objetivo < 60 s):** link de WhatsApp → página de evento (precio total visible) → elegir entrada → login con correo mágico/Google (1 paso) → checkout con **línea de tiempo de la garantía** → pago → "Mis entradas" con estado en vivo.
2. **Vender (objetivo < 2 min):** subir PDF/captura o "conectar ticketera" (simulado) → pipeline de verificación con progreso visible → confirmar datos extraídos → precio con sugerencia y tope → publicar → tarjeta OG lista para compartir.
3. **Verificación:** pHash (dup en plataforma) → decodificación QR/código de barras → OCR → modelo de visión (consistencia tipográfica, señales de edición, evento/fecha) → reglas duras → puntaje + explicación legible. Duplicado = bloqueo; evento/fecha no coincide = rechazo; señales de edición = revisión manual.
4. **Reemisión:** `held` → `TicketIssuerAdapter.invalidate(original)` → `reissue(comprador)` → nuevo QR a su nombre → momento de celebración.
5. **Disputa:** botón en "Mis entradas" → asistente IA de primera línea (preguntas guiadas, evidencia) → traspaso a humano → resolución en admin → `refunded` o `released`.
6. **Lista de espera:** evento agotado → "Avísame" con precio máximo opcional → alerta por correo (y push PWA) al publicarse una entrada que calce; ventana de prioridad de 10 min.
7. **Perfil del vendedor** (`/vendedor/[id]`, hecho en M1 con datos semilla): calificación promedio y distribución, reseñas, ventas anteriores, reclamos, % de ventas al precio oficial o menos, y entradas a la venta. Se abre desde el nombre del vendedor en cada entrada. **Privacidad:** cada venta muestra evento, tipo de entrada, ciudad y mes; nunca la fecha exacta ni quién compró. Las reseñas muestran nombre e inicial del comprador. Nunca se muestran teléfono, correo ni redes (H7).
7b. **Organizador:** activar reventa, tope, reglas de nominación (nombre/RUT/género), validación de público (feature flag, ej. credencial universitaria), lista de titulares actualizada con contacto de emergencia, export CSV para control de acceso.
8. **Ofertar** (demo hecha en M1: botón "Ofrecer" en cada entrada, hoja con total en vivo y `/mi-perfil` con ofertas pendientes, aceptadas y cerradas; guardado solo en el navegador y vendedor simulado): en el boleto, botón secundario "Ofrecer otro monto" junto a "Comprar por $X" → el comprador digita su monto y ve "Tu oferta $X + tarifa $Y = total $Z" → envía (requiere sesión) → el vendedor recibe aviso y acepta, rechaza o contraoferta → si se acepta, el comprador recibe aviso y paga en 15 min por el checkout normal.

---

## 6. H7 — que saltarse la plataforma no tenga sentido
- Contacto del vendedor **oculto siempre**; no se necesita: la entrega es dentro de la plataforma.
- Chat solo post-reserva, con **enmascaramiento** de teléfonos, @usuarios, correos, links y números escritos en palabras; se registra el intento (métrica, no castigo automático).
- La garantía, la reemisión y la reputación **solo existen dentro**. Copy explícito: "Si pagas por fuera, no te podemos proteger".
- **Ofertas dentro de la plataforma:** quien quiere negociar no necesita irse a WhatsApp; la negociación queda registrada y protegida.
- Métricas: tasa de intentos de bypass por conversación, publicaciones retiradas sin venta tras chat, conversión publicación→venta.

## 7. Instrumentación desde el día 1

| Hipótesis | Eventos / métricas |
|---|---|
| H7 viabilidad | `offer_sent`, `offer_accepted`, `offer_countered`, `offer_expired`, `offer_paid`, descuento promedio aceptado vs precio publicado, `checkout_viewed`, `fee_shown` (variante), `order_paid`, `chat_bypass_attempt`, `listing_withdrawn_after_chat`, conversión por variante de tarifa |
| H3 B2B | `organizer_signup`, `resale_enabled`, `price_cap_edited`, `holders_exported`, uso semanal del panel |
| H4 IA | decisión, duración, puntaje, override manual (→ falso positivo/negativo), tiempo en cola manual, % que abandona en verificación |
| H8 adquisición | `og_card_shared`, visitas con `utm_source=whatsapp/instagram`, tiempo a primera compra |
| Criterio de éxito | tiempo landing→pago (p50/p90), scroll/tiempo en bloque de garantía |

---

## 8. Dirección de diseño — "Afiche de tocata" (risografía)

> Revisada en M1: la primera versión (tinta casi negra + bermellón, papel crema) caía en los clichés de páginas generadas por IA. Se reemplazó por una dirección propia del mundo de las tocatas y fiestas en Chile.

- **Registro noche (descubrir):** azul **ultramar** `#1A1F7A` como color dominante, con grano de risografía y un halo de luz azul. Acento **rosa flúor** `#FF62AE` solo para acciones y el sello.
- **Registro calma (pagar, garantía):** fondo **hielo** `#F4F6FC`, tinta `#12164F`, el mismo ultramar como color de confianza. El rosa nunca aparece aquí.
- **Estados:** verde `#00744A` (bajo el oficial, éxito), rosa suave `#FFE2EF` (sobre el oficial); paleta corta: ultramar, blanco, niebla y rosa (sin amarillo ni lila, revisado 10-nov).
- **Tipografía:** Archivo con eje de ancho: **expandida** para títulos (afiche) y **condensada** para precios y fechas. **Atkinson Hyperlegible Next** para texto; los dígitos usan Archivo para evitar el cero tachado en precios.
- **Firma visual:** el **boleto** (papel con muescas y perforación que separa la información del botón de compra) y el **sello** circular "Reemisión oficial / Pago protegido", único elemento con animación automática.
- Sin etiquetas en mayúsculas, sin numeración decorativa (solo la línea de tiempo, que sí es secuencia), sin metadatos unidos con puntos.
- **Home dinámica** (inspirada en el ritmo de byearly.com, con diseño propio): cinta infinita de afiches tipográficos en tintas de risografía, nombre del evento destacado que rota, cinta rosa de entradas recién publicadas, barra superior que flota al hacer scroll, y "Cómo funciona" con tarjetas que se apilan (pestañas Quiero comprar / Quiero vender). Todo el movimiento se puede pausar con un botón (WCAG 2.2.2) y se detiene con `prefers-reduced-motion`.
- Documentación viva en `/design`. Lighthouse móvil M1: 98–99 rendimiento, 100 accesibilidad.

## 9. Opciones de marca (dominio .cl por verificar en NIC Chile)

1. **Pasada** — "pasar la puerta" y "qué pasada"; pasada.cl
2. **Altiro** — chilenismo de rapidez: "tu entrada, altiro"; altiro.cl
3. **Traspaso** — describe exactamente la reemisión; traspaso.cl
4. **Fila Cero** — sin filas ni rebotes en la puerta; filacero.cl
5. **Sello** — la entrada sellada/verificada; sello.cl (probablemente ocupado → selloentradas.cl)

## 10. Legal y seguridad (resumen operativo)
- Ley 21.719: consentimiento granular versionado, minimización (RUT solo si el evento lo exige o KYC vendedor), derechos ARCO+portabilidad desde el perfil (`data_requests`), registro de tratamientos en `/legal`, cifrado de RUT/documentos.
- Ley 19.496: precio total antes de pagar, términos de garantía y reembolso, canal de reclamos con número de seguimiento.
- Antifraude: rate limiting por IP/usuario, verificación de correo + teléfono (OTP) para vender, KYC escalonado por volumen, señales de cuentas múltiples (dispositivo, teléfono, cuenta MP), audit log encadenado.
- OWASP Top 10, CSP estricta, validación de MIME y tamaño, re-codificación de imágenes subidas, URLs firmadas de corta duración, secretos solo en servidor.
- Todos los textos legales con banner **"Borrador — pendiente de revisión de abogado"**.

---

## 11. Milestones

| # | Entregable | Criterio de aceptación |
|---|---|---|
| **M1** | Sistema de diseño + `/design`, home con buscador y tendencias, página de evento, listado con precio total e indicador justo; semillas de ~12 eventos chilenos ficticios | Lighthouse móvil ≥ 85; revisión visual 375/1440; tests de `pricing` |
| **M2** ✅ | Auth (código de 6 dígitos por correo + Google, SMS opcional), perfil con consentimiento versionado, publicar entrada, pipeline de verificación (QR + huellas + reglas + Claude visión tras `AI_MODE=claude`), cola de revisión manual con métricas H4 | Publicación < 2 min en prueba (E2E: segundos); tests de reglas duras y duplicados (unit + PGlite + E2E) |
| **M3** ✅ | Checkout con línea de tiempo de garantía, **ofertas** (enviar, aceptar/rechazar/contraofertar, vencimientos, aviso por correo), `MockPaymentProvider`, FSM de escrow, webhooks idempotentes, audit log | Tests de todas las transiciones válidas/ inválidas e idempotencia; E2E comprar y E2E ofertar→aceptar→pagar; tests de validación y vencimiento de ofertas |
| **M4** ✅ | `MockIssuerAdapter` + stubs, reemisión, "Mis entradas" con QR nuevo, lista de espera y alertas, PWA instalable | E2E comprar→reemitir; alerta de lista de espera dispara |
| **M5** ✅ | Panel organizador, admin (disputas, reembolsos, cola, métricas H3/H4/H7, tarifas), chat enmascarado, asistente IA de soporte | E2E disputar; export CSV válido |
| **M6** | Pulido, WCAG 2.2 AA, performance, SEO, OG images, E2E completos | Lighthouse móvil ≥ 90; axe sin errores serios |

Integración real de Mercado Pago queda **fuera del camino crítico**: entra cuando R1 esté resuelto con la pasarela.

**Estado al 15-nov-2026:** M3, M4 y M5 publicados (migraciones 0008, 0011 y 0012). El cobro sigue siendo de prueba (`PAYMENTS_PROVIDER=mock`) y la reemisión simulada (`ISSUER_ADAPTER=mock`): R1 y R2 siguen abiertos. Qué configurar para operar: `docs/operacion.md`.

## 12. TODOs explícitos (no silenciosos)
- [ ] Probar con dos cuentas reales: oferta → orden → pago de prueba → transferencia → reclamo → resolución; chat y reseña (cubierto por pruebas SQL y de navegador en la demo, no con personas)
- [ ] Variables en Vercel: `CRON_SECRET` (tareas diarias) y `SMTP_*` (correos de aviso). Sin ellas el sitio funciona; solo no manda correos
- [ ] Dar rol admin a la cuenta del equipo y asociar al CAAE a su panel (`/admin/productoras`)
- [ ] Respuesta comercial de Mercado Pago sobre liberación controlada en Chile (R1)
- [ ] Revisión legal: custodia de fondos, reventa con sobreprecio, términos y privacidad
- [ ] Contratos reales con ticketeras (los stubs no llaman a nada)
- [ ] Fuente real de precios oficiales (en MVP se cargan manualmente por organizador/admin)
- [ ] Validación de credencial universitaria: solo flag + mock en MVP
- [ ] Verificación de dominio de la marca elegida (revent.cl)
- [ ] Videos del hero: hoy se enlazan clips gratuitos de Mixkit; reemplazar por videos propios alojados en el proyecto
- [ ] Contador "entradas reemitidas" usa un número semilla (1.284); en producción debe ser un COUNT real
- [ ] Copy de garantía ("el vendedor cobra después de que entras") depende de R1; ajustar si la pasarela no permite retener hasta el evento
- [ ] Lista de espera (M4): hoy el estado vacío solo lo anuncia
- [ ] OG image por publicación individual (hoy es por evento)
- [ ] Compra y Mis entradas en demo: el pago es simulado (localStorage), la reemisión "termina" a los 8 s y ~1 de cada 5 compras se rechaza para mostrar el reembolso; los QR son reales pero de demostración. Reemplazar por `orders` + `escrow_transactions` + reemisión vía `TicketIssuerAdapter` (M3/M4)
- [ ] Billetera: saldo, retenido y movimientos se calculan de las compras del navegador; en producción salen del libro del escrow y la transferencia al banco va por la pasarela
- [ ] Reseñas reales (M4): pedir la reseña al comprador 24 h después del evento, solo con orden `released`; moderación de comentarios (filtro de datos de contacto, insultos) y derecho a respuesta del vendedor
- [ ] Perfil del vendedor usa historial semilla (`lib/data/seed-history.ts`)
- [ ] Ofertas de demo viven en localStorage (`lib/offers-store.ts`) con respuesta simulada del vendedor; M3 las pasa a la tabla `offers`, con avisos por correo y pago real
- [ ] Panel del vendedor para responder ofertas (M3)
- [x] Cuenta y "Mis publicaciones" reales con Supabase Auth y el pipeline de verificación (M2). Sin variables de Supabase la demo sigue en localStorage, ahora con la verificación real del archivo
- [ ] Crear el proyecto Supabase, correr migraciones 0001–0004 + `seed.sql`, plantilla de correo con `{{ .Token }}`, SMTP propio y variables en Vercel (`docs/supabase.md`)
- [ ] Clave de la Claude API y `AI_MODE=claude` en Vercel; armar un set de 30–50 entradas reales (válidas, editadas, de otro evento) para medir aprobación, falsos positivos y tiempo antes de confiar en la aprobación automática (H4)
- [ ] Avisos por correo al vendedor cuando su entrada en revisión se aprueba o rechaza (hoy lo ve en Mis publicaciones)
- [ ] Verificación de identidad (KYC nivel 1) para vendedores con más volumen: proveedor por elegir
- [ ] Códigos de barras (no QR) no se leen todavía: esas entradas van a revisión manual
- [ ] Rate limit de la demo es por instancia del servidor (memoria); con Supabase se cuenta en la base (10 publicaciones por hora por usuario)
- [ ] "Quiénes somos" en el pie: revisar el texto con el equipo
- [ ] **Revisión legal fútbol:** confirmar si la tarifa de servicio cuenta como "precio superior" bajo la Ley 19.327; si cuenta, en fútbol la tarifa debe cobrarse al vendedor o ser 0. Además, las entradas de fútbol son nominativas con RUT: el cambio de titular requiere acuerdo con el club o la ticketera
- [ ] Catálogo: 35 eventos, 22 vendedores y 91 entradas de demostración en 5 categorías (`lib/domain/categories.ts`); migración 0002 agrega `deporte`, subcategoría y regla de fútbol
- [x] Repositorio con Supabase: el catálogo sigue en código (espejado a la base con `supabase/seed.sql`, generado y verificado por test) y las publicaciones reales se suman a las de demostración (`lib/data/db-catalog.ts`)
- [x] Login con código de 6 dígitos (`autocomplete="one-time-code"`), Google oculto en navegadores de Instagram/TikTok y compra guardada en la URL (`/entrar?next=`)
- [ ] Celular: "Mis entradas" con QR disponible sin internet (service worker) y botones Apple Wallet / Google Wallet (M4); probar el flujo completo en iPhone y Android reales y dentro del navegador de Instagram/TikTok
- [x] ~~Gala Comercial UC~~ terminó y salió del catálogo el 22-nov (sus filas quedan en la base como registro). Reemplazada por **Marejada** (fiesta, 5-dic, Aguas Claras 651, General $25.000, trato directo; nombre, fecha y texto inventados por el equipo). Contadores de toques en Comprar/Vender (`0013_button_clicks.sql`, visibles en `/admin`).
- [x] ~~Marejada~~ salió del sitio el 7-dic (sus filas y sus contadores quedan en la base como registro; `/admin` los sigue mostrando). El sitio queda como demostración pura para mostrar a productoras: la portada parte con el video, no hay eventos reales y `/vender` queda en **modo prueba**: cualquiera, sin cuenta, publica en un evento de ejemplo (con su entrada o una de ejemplo que se dibuja en el navegador con un QR único), ve la verificación completa y no se guarda nada. Ojo: si algún día se activa `AI_MODE=claude`, cada prueba gasta una lectura de IA (límite: 20 por hora por IP).
- [ ] (histórico) **Gala Comercial UC (primer evento real, 12-nov):** confirmar con CAAE los tipos de entrada y precios oficiales (hoy un solo "General" a $25.500, el "desde" publicado), el tope de reventa, si son nominativas y el uso del nombre de Itaú como auspiciador. El arte de la portada es propio (no el afiche); si CAAE manda el afiche en archivo, se puede agregar en el recuadro
- [ ] Con cuentas reales solo se publican entradas de eventos `real`; los demás eventos llevan la etiqueta "Ejemplo" en todo el sitio
- [ ] CSP completa (scripts y estilos con nonce, lista de orígenes para los videos del hero). Hoy solo van las cabeceras que no cambian cómo se ve la página (`next.config.ts`)
- [ ] El tope usa el "precio pagado" que declara el vendedor: fuera del fútbol, quien declare más de lo que pagó sube su propio tope. M2 compara lo declarado con el precio que lee la verificación de la entrada y manda a revisión manual si no calza
- [ ] Hero del inicio en celular: con videos propios, agregar `poster` (imagen) por video; hoy se muestra un degradado de marca mientras cargan

## 13. Fuera de alcance
App nativa (sí PWA), subastas, cripto, integración real con ticketeras, pagos en cuotas.

**Fútbol (cambio de alcance, 10-nov):** se incluye en la categoría Deportes. La Ley 19.327 (art. 27 a) sanciona revender entradas de fútbol profesional a un precio superior al del organizador, por eso esos eventos tienen `regulated = 'ley_19327'` y el tope es el precio oficial (en el dominio y en la base de datos).
