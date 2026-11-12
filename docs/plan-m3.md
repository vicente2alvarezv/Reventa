# Plan M3: compra real con pago retenido (escrow)

> 12-nov-2026 · Rama `m3-checkout-escrow` (no está en `main`: nada de esto está publicado todavía)

## 1. Dónde estamos

| Pieza | Estado hoy | Problema que deja |
|---|---|---|
| Cuentas, perfil y verificación de entradas (M2) | Real, en producción | — |
| Ofertas entre usuarios | Reales desde el 12-nov (0005) | "Pagar" una oferta marca la entrada vendida directo, sin orden ni registro del dinero |
| Botón **Comprar** en entradas reales | Simulado: crea la compra solo en el celular del comprador | La entrada **sigue publicada**: otra persona puede "comprarla" de nuevo; el vendedor no se entera |
| Mis entradas y Billetera | Calculadas en el navegador (demo) | No reflejan compras ni ventas reales |
| Reemisión | Simulada (8 s) | Se mantiene simulada en M3; la real es M4 |
| Avisos | Ninguno fuera del correo de ingreso | El vendedor no sabe que le ofrecieron o le compraron si no entra a Mi perfil |

**Conclusión:** el hueco más grande es que una entrada real se puede "vender" sin que el sistema lo sepa. M3 lo cierra: toda compra (directa o por oferta) pasa por una **orden** con su máquina de estados, y la entrada queda reservada o vendida de verdad.

## 2. Qué incluye M3 (alcance)

1. **Órdenes y escrow:** cada compra crea una orden que reserva la entrada por 10 minutos. Pagar (simulado) la pasa a **pago retenido**. Después viene la reemisión (aliados) o la transferencia (no aliados), y la liberación al vendedor.
2. **Checkout real** para entradas reales: mismo diseño de hoy (registro calma, línea de tiempo de la garantía), con la reserva y el pago simulado conectados a la orden.
3. **Ofertas → orden:** "Pagar" una oferta aceptada crea la orden al monto acordado, en vez de marcar vendida directo.
4. **Mis entradas reales:** las compras salen de la base de datos (estado del escrow con palabras simples) y el QR de demostración se muestra cuando la entrada queda reemitida.
5. **Ventas y billetera reales del vendedor:** retenido, por liberar y liberado, salen del registro del escrow.
6. **Disputas:** el comprador reporta un problema desde Mis entradas (el dinero sigue retenido) y el admin resuelve con reembolso o liberación.
7. **Tareas automáticas:** vencimiento de reservas y ofertas, y liberación automática 24 h después del evento si nadie reclamó.
8. **Avisos por correo** al vendedor (oferta nueva, venta) y al comprador (oferta respondida, entrada lista).
9. **Auditoría:** cada movimiento de dinero queda en un registro encadenado que no se puede editar.

**Fuera de M3:** cobro real (depende de R1, Mercado Pago), reemisión real con ticketeras (M4) y panel de productoras (M5).

## 3. Ya está listo en la rama (probado, sin publicar)

| Archivo | Qué hace | Pruebas |
|---|---|---|
| `lib/domain/escrow.ts` | Máquina de estados: 9 estados, 12 eventos, quién puede hacer cada cosa, textos para el comprador | `tests/unit/escrow.test.ts` (12): caminos felices, todo movimiento inválido rechazado, un vendedor nunca puede liberarse plata a sí mismo |
| `supabase/migrations/0007_orders_escrow.sql` | Órdenes (una sola orden viva por entrada), registro del escrow sin ediciones, auditoría encadenada por hash, webhooks idempotentes, `transition_escrow()`, `create_order()`, vencimientos, transferencia del vendedor, disputas, `my_orders()` | `tests/unit/escrow-sql.test.ts` (14): la tabla de reglas SQL es idéntica a la del código, cobro igual al del sitio, reserva y vencimiento, idempotencia (el mismo aviso dos veces mueve la orden una vez), permisos, privacidad, detección de alteraciones en la auditoría |
| `lib/integrations/payment/` | Interfaz `PaymentProvider`; proveedor **simulado** (aprueba, o rechaza si el total termina en 13 pesos para mostrar ese caso); firma HMAC de webhooks con ventana de 5 min; Mercado Pago como contrato documentado sin implementar (R1) | `tests/unit/payment.test.ts` (6) |

Total del proyecto en la rama: **140 pruebas unitarias + todas las comprobaciones SQL en verde**.

**Ojo:** la migración 0007 **ya quedó aplicada en la base de datos real**. La aplicó la versión de prueba (*preview*) que Vercel arma al subir la rama, porque comparte la base con producción. Solo agrega tablas y funciones que el sitio publicado todavía no usa, así que nada cambió para los usuarios. Desde el commit `a5696ef`, solo producción aplica migraciones.

## 4. Lo que falta para publicar M3 (en orden)

| # | Tarea | Archivos | Criterio de listo |
|---|---|---|---|
| 1 | Webhook de pagos `POST /api/webhooks/payments/[provider]`: verifica la firma, registra el evento una vez (`record_webhook`) y llama `transition_escrow` con el id del evento como clave | `app/api/webhooks/payments/[provider]/route.ts`, `lib/payments/process.ts` | Pruebas: firma mala → 401; el mismo evento dos veces → un solo cambio |
| 2 | Acción `pay(orderId)` del checkout: `create_order` → `createCharge` → el simulado se manda su propio webhook firmado | `app/comprar/actions.ts` | E2E demo intacto; en modo real la entrada queda reservada y después vendida |
| 3 | Checkout para entradas reales: contador de 10 min, "Pagar $X", resultado aprobado o rechazado, entrada que ya no está disponible | `app/comprar/[listingId]/page.tsx`, `components/pay-button.tsx` | El computador queda idéntico en la demo (comparación de capturas) |
| 4 | Oferta aceptada → "Pagar" crea la orden (`create_order(listing, offer)`), y se retira el `pagar` directo de 0005 | `components/real-offers.tsx`, migración 0008 | Prueba SQL: pagar sin orden ya no es posible |
| 5 | Mis entradas real (`my_orders`): estados con `escrowLabel`, QR al quedar reemitida, botón "Tengo un problema" (disputa) | `components/my-tickets.tsx`, `lib/orders-real.ts` | E2E demo intacto; prueba SQL de disputa |
| 6 | Reemisión simulada (adaptador `MockIssuerAdapter`): al quedar retenido, aliados pasan a reemitida tras unos segundos y no aliados esperan "Ya transferí" del vendedor | `lib/integrations/issuers/mock.ts`, tarea programada | Con la misma clave no se duplica |
| 7 | Ventas y billetera del vendedor desde el escrow | `components/wallet.tsx`, Mi perfil | Montos iguales al registro |
| 8 | Tareas automáticas cada 5 min: vencer reservas y ofertas y liberar lo que corresponda | `app/api/cron/escrow/route.ts` + `vercel.json` (Vercel Cron, protegido con `CRON_SECRET`) | Idempotente; prueba con reloj adelantado |
| 9 | Avisos por correo: oferta nueva, oferta respondida, venta, entrada lista | `lib/notify.ts` (SMTP de Gmail ya configurado, vía `nodemailer`; variables `SMTP_*`) | No más de un correo por evento (clave de idempotencia) |
| 10 | Panel de disputas en `/admin` (reembolsar o liberar, con motivo) | `app/admin/disputas` | Prueba de permisos: solo admin |
| 11 | Pruebas de punta a punta | `tests/e2e/escrow.spec.ts` (modo demo) + recorrido real con dos cuentas | PLAN: "E2E comprar y E2E ofertar→aceptar→pagar" |

Cada tarea entra con su commit y la batería completa en verde (lint, tipos, unit, SQL, E2E, capturas de computador). La migración 0007 se aplica sola al publicar la rama, igual que las anteriores.

| 12 ✅ | Tarifa nueva en la base de datos: migración 0008 con `public.service_fee(price)` = máx($2.990; 8%) y `create_order` usándola (0007 ya quedó aplicada con 10%) | `supabase/migrations/0008_service_fee.sql` | Prueba: `service_fee` en SQL = `serviceFee()` del código para 1.000 precios |

## 5. Decisiones (respondidas el 12-nov)

1. **Liberación en eventos no aliados:** ✅ 24 h después del evento si no hay reclamo.
2. **Correos de aviso:** ✅ desde `revent.contacto@gmail.com` por ahora; sin comprar dominio todavía.
3. **Tarifa:** ✅ variable, aplicada en el sitio el 12-nov: máx($2.990; 8%). Análisis en `docs/tarifa.md`.
4. **Pago real:** pedido "nada de demostración, ahora es real". **Pendiente:** cobrar dinero real necesita una cuenta de pasarela (Mercado Pago, Webpay o Flow) a nombre de alguien con RUT y la definición de quién retiene el dinero (R1, Ley Fintec). Ver la pregunta abierta en la conversación del 12-nov.

## 6. Riesgos

- **R1 sigue abierto:** sin una pasarela que retenga el dinero, el escrow es real como registro pero el cobro es simulado. No se puede anunciar "pago protegido" con plata de verdad hasta resolverlo. Acción: consulta comercial a Mercado Pago Chile y, en paralelo, a otra pasarela con custodia.
- **Correo de Gmail como remitente** de avisos transaccionales: puede caer en spam y tiene un límite diario.
- **Reemisión simulada:** "Lista para usar" no garantiza todavía que el QR original se anule. El texto debe decirlo mientras sea demostración.
- **Vercel Cron en plan gratis:** una ejecución al día. Para cada 5 minutos se necesita el plan Pro o `pg_cron` en Supabase (disponible en el plan gratis). Recomiendo `pg_cron`.

## 7. Otros cambios posibles (después de M3)

1. **Aviso visible de ofertas nuevas:** un punto en "Mi perfil" de la barra inferior cuando hay ofertas por responder.
2. **"Tu plata protegida" en la primera pantalla** (idea abierta de las auditorías de diseño).
3. **Lista de espera** para eventos agotados (M4), conectada a las publicaciones nuevas.
4. **Probar con ventas reales** que las ofertas (contraoferta con una sola ronda, 2 h para responder, 15 min para pagar) no espanten a nadie.
5. **Borrar el proyecto Supabase sobrante** (*byzantine-jacket*) y **cambiar la contraseña** de la cuenta de Gmail.
