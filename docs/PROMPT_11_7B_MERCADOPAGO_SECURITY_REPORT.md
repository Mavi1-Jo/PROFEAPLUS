# PROFEA A+ — PROMPT 11.7B Seguridad MercadoPago

## 1. Objetivo
Reforzar la seguridad del flujo de MercadoPago implementando verificación de firma HMAC en webhooks, tracking de suscripciones en base de datos y validación de propiedad (ownership) en cancelaciones.

## 2. Hallazgos previos
- Webhooks no verificaban la autenticidad de la fuente (riesgo de spoofing).
- El endpoint de cancelación no validaba que el `preapprovalId` perteneciera al usuario autenticado.
- No se guardaba registro persistente de los `preapproval_id` generados en checkout.

## 3. Migración DB
Se creó la migración `20260510000000_add_mercadopago_subscription_tracking.sql` que extiende la tabla `subscriptions` con:
- `provider`: para diferenciar MP de Stripe (legacy).
- `mp_preapproval_id`: ID único de suscripción en MP (con índice UNIQUE).
- `mp_status`, `mp_plan`, `mp_payer_id`: datos de tracking.
- `mp_metadata`: para contexto adicional sin schema rígido.

## 4. HMAC webhook
Se implementó `src/lib/mercadopago-webhook.ts` siguiendo la documentación oficial:
- Parseo de headers `x-signature` y `x-request-id`.
- Construcción de template `id;request-id;ts;`.
- Cálculo de HMAC SHA256.
- Comparación timing-safe con `crypto.timingSafeEqual`.
- **Modo seguro:** En producción, si falta `MP_WEBHOOK_SECRET`, se rechaza el webhook (401). En desarrollo se emite un warning.

## 5. Tracking mp_preapproval_id
- **Checkout:** Al crear una suscripción en MP, se guarda inmediatamente el `preapproval_id` en la tabla `subscriptions` con estado `pending`.
- **Webhook:** Se actualiza la fila correspondiente en cada notificación, manteniendo sincronizado el estado y el plan.

## 6. Cancel ownership
El endpoint `/api/payments/cancel` ahora:
1. Busca la suscripción en la base de datos por `mp_preapproval_id`.
2. Valida que el `user_id` de la fila coincida con el `auth.uid()` del usuario.
3. Si no coincide, retorna 403 Forbidden.
4. Si coincide, procede con la cancelación en MP y actualiza el estado local.

## 7. Billing UI
La interfaz sigue usando `profiles.plan` como fuente de verdad para el gating, lo cual es correcto e idempotente con el flujo de webhooks actualizado.

## 8. System health
Se agregaron checks a `src/app/actions/system-health.ts`:
- `mercadopago_webhook_secret`: Verifica si la clave HMAC está configurada.
- `app_url`: Verifica la URL base para callbacks.

## 9. QA seguro
- Se validó la lógica de firma HMAC (helper puro).
- Se ejecutó `npm run lint`, `tsc` y `npm run build`.
- No se realizaron cobros reales ni llamadas a MP con tokens LIVE.

## 10. Validaciones técnicas
- `npm run lint`: ✅ (0 errores)
- `npx tsc --noEmit`: ✅ (0 errores)
- `supabase db push`: ✅ Aplicado correctamente.

## 11. Seguridad
- No se exponen tokens ni secretos en logs o respuestas.
- Uso de `timingSafeEqual`.
- Validación estricta de `APP_URL`.

## 12. Veredicto
**MercadoPago está listo para prueba sandbox controlada.**
Para go-live real solo falta:
1. Configurar `MP_WEBHOOK_SECRET` en Vercel.
2. Cambiar `MP_ACCESS_TOKEN` a modo LIVE.

## 13. Próximo paso
Pruebas de integración en entorno Preview con `MP_WEBHOOK_SECRET` configurado.
