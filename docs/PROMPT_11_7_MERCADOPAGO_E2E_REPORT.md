# PROFEA A+ — PROMPT 11.7: MercadoPago E2E Audit

**Fecha:** 2026-05-10  
**Estado:** ✅ Ejecutado  
**Commit inicial:** `9946aca`

---

## 1. Objetivo

Auditar el flujo MercadoPago de extremo a extremo: variables, checkout, webhook, modelo de datos, gating de plan y seguridad. Sin ejecutar cobros reales.

---

## 2. Variables MercadoPago

| Variable | Local | Vercel Production | Vercel Preview | Estado |
|---|---|---|---|---|
| `MP_ACCESS_TOKEN` | ✅ SET (41 chars) | ✅ Encrypted | ✅ Encrypted | OK |
| `APP_URL` | ✅ SET (21 chars = `http://localhost:3000`) | ✅ Encrypted | ✅ Encrypted | OK |
| `MP_WEBHOOK_SECRET` | ❌ MISSING | ❌ No configurado | ❌ No configurado | No implementado aún |
| `MERCADO_PAGO_ACCESS_TOKEN` | ❌ MISSING | ❌ N/A | ❌ N/A | OK — variable incorrecta, código usa `MP_ACCESS_TOKEN` |

### Modo de token local

| Check | Resultado |
|---|---|
| Prefijo detectado | `TEST-` |
| Modo | TEST — sandbox seguro |
| Longitud | 41 caracteres |
| Cobro real permitido | NO |

---

## 3. Código auditado

| Archivo | Función | Riesgo detectado | Acción |
|---|---|---|---|
| `src/lib/mercadopago.ts` | Cliente MP (`MercadoPagoConfig`) | Ninguno — server-only, `process.env.MP_ACCESS_TOKEN` | ✅ OK |
| `src/app/api/payments/checkout/route.ts` | Crea preapproval (suscripción) | `back_url` con fallback hardcodeado `https://www.tusistema.com` | ✅ CORREGIDO |
| `src/app/api/payments/webhook/route.ts` | Recibe notificaciones MP | Sin verificación de firma HMAC | ⚠️ Documentado (ver §9) |
| `src/app/api/payments/cancel/route.ts` | Cancela suscripción | No verifica que `preapprovalId` pertenezca al usuario | ⚠️ Documentado (ver §9) |
| `src/app/app/billing/page.tsx` | Página plan/facturación | Ninguno — usa datos reales de DB | ✅ OK |
| `src/lib/plans.ts` | Definición de planes | Ninguno | ✅ OK |
| `src/lib/usage.ts` | Gating de uso IA | Ninguno | ✅ OK |

---

## 4. Modelo de datos billing

### Tabla `profiles` (authoritative para plan)

| Campo | Uso | Estado |
|---|---|---|
| `user_id` | FK a `auth.users` | ✅ ON DELETE CASCADE |
| `plan` | `free` / `pro` / `premium` | ✅ DEFAULT `'free'` |
| RLS SELECT | owner-only | ✅ `auth.uid() = user_id` |
| RLS UPDATE | owner-only | ✅ `auth.uid() = user_id` |

### Tabla `subscriptions` (heredada de Stripe, sin uso activo)

| Campo | Estado | Nota |
|---|---|---|
| `user_id` | ✅ FK auth.users, UNIQUE | ✅ |
| `stripe_customer_id` | ⚠️ Legacy | No usado por MP — columna sin datos activos |
| `stripe_subscription_id` | ⚠️ Legacy | No usado por MP — columna sin datos activos |
| `status` | ⚠️ No actualizado | Webhook actualiza `profiles.plan`, no esta tabla |
| `mp_preapproval_id` | ❌ No existe | No se trackea el ID de suscripción MP en DB |
| RLS SELECT | ✅ owner-only | `auth.uid() = user_id` |

**Nota:** El webhook actualiza `profiles.plan` directamente usando `service_role`, no la tabla `subscriptions`. Esta tabla existe con schema de Stripe heredado pero no se usa en el flujo activo de MP. El plan efectivo del usuario está en `profiles.plan`.

**Riesgo:** Sin `mp_preapproval_id` en DB, no se puede verificar propiedad de suscripción en `cancel/route.ts`. Ver §9.

---

## 5. Gating de plan y límites

### Planes definidos

| Plan | Límite mensual | Precio |
|---|---|---|
| Free | 10 acciones | $0 |
| Pro | 200 acciones | $4.990 CLP/mes |
| Premium | 600 acciones | $9.990 CLP/mes |

### Acciones IA con gating verificado

| Server Action | Función gating | Estado |
|---|---|---|
| `grading.ts` | `assertWithinPlanLimit` | ✅ |
| `report.ts` | `consumeUsageOrThrow` | ✅ |
| `institutional-documents.ts` | `consumeUsageOrThrow` | ✅ |
| `messages.ts` | `assertWithinPlanLimit` | ✅ |
| `quality-checks.ts` | `consumeUsageOrThrow` | ✅ |
| `question-bank.ts` | `consumeUsageOrThrow` | ✅ |
| `reinforcement.ts` | `consumeUsageOrThrow` | ✅ |
| `resources.ts` | `consumeUsageOrThrow` | ✅ |
| `memory.ts` | `assertWithinPlanLimit` | ✅ |

### Seguridad del gating

| Check | Estado |
|---|---|
| Fallback a `"free"` si no hay perfil | ✅ `(profile?.plan \|\| "free")` |
| Verificación ANTES de invocar IA | ✅ |
| Registro DESPUÉS de generación exitosa | ✅ `recordUsageEvent` post-llamada |
| Límite no se abre por error de billing | ✅ — falla → plan "free" conservador |
| Duplicidad webhook → plan no cambia si ya es Pro | ✅ — upsert idempotente |

---

## 6. Checkout

| Check | Estado |
|---|---|
| Requiere usuario autenticado (`getUser()`) | ✅ |
| Usa `MP_ACCESS_TOKEN` solo server-side | ✅ sin `NEXT_PUBLIC_` |
| Valida plan (`plan in PLANS && plan !== "free"`) | ✅ |
| Usa `APP_URL` para `back_url` | ✅ (CORREGIDO en este prompt) |
| No usa fallback hardcodeado | ✅ (CORREGIDO — antes era `https://www.tusistema.com`) |
| Devuelve solo `url` (no token ni datos sensibles) | ✅ |
| Error no expone token | ✅ — mensaje genérico al cliente |
| `external_reference` contiene `user_id__plan` | ✅ — ligado al usuario autenticado |
| Falla si `APP_URL` no configurada | ✅ (CORREGIDO — retorna 500 con mensaje seguro) |

---

## 7. Webhook

| Caso webhook | Resultado esperado | Estado |
|---|---|---|
| `preapproval` approved/authorized | Actualiza `profiles.plan` a plan contratado | ✅ |
| cancelled / paused | Revierte `profiles.plan` a `"free"` | ✅ |
| pending (no manejado explícitamente) | Cae a `default` → log sin cambio de plan | ✅ correcto |
| Evento desconocido (tipo ≠ preapproval) | Retorna `{ received: true }` sin procesar | ✅ |
| Evento duplicado | `UPDATE` idempotente en `profiles.plan` | ✅ |
| Sin `preapprovalId` | Retorna `{ received: true }` sin error | ✅ |
| `external_reference` inválida | `console.error` + retorna 400 | ✅ |
| Error de API MP | `console.error` + retorna 500 genérico | ✅ no expone token |
| Verificación HMAC de firma | ❌ No implementado — `MP_WEBHOOK_SECRET` no existe | ⚠️ Riesgo (ver §9) |

### Cómo recibe notificaciones

- Ruta: `POST /api/payments/webhook`
- Lee `type` y `data.id` de query params y/o body
- Verifica el estado actual consultando MP con `preapproval.get({ id })`
- Usa `createServiceClient()` para actualizar `profiles.plan`

---

## 8. Prueba segura realizada

| Prueba | Resultado |
|---|---|
| Checkout real ejecutado | NO |
| Sandbox ejecutado (llamada a MP API) | NO — token TEST confirmado, sin llamada real |
| Compilación del endpoint | ✅ `npm run build` pasa |
| TypeScript del endpoint | ✅ `tsc --noEmit` pasa |
| Tests E2E automatizados | Sin tests billing — documentado como pendiente |
| Cobro real | NO |

---

## 9. Riesgos encontrados

| Riesgo | Severidad | Recomendación |
|---|---|---|
| Webhook sin verificación HMAC de firma | Media | Agregar `MP_WEBHOOK_SECRET` y verificar firma antes de procesar. Cualquiera que conozca la URL podría falsificar notificaciones. Mitigante: el webhook llama a `preapproval.get()` para verificar el estado real en MP — no confía solo en el body. | 
| `cancel/route.ts` no verifica propiedad del `preapprovalId` | Media | Si un usuario conoce el `preapproval_id` de otro, puede cancelarlo. Fix: guardar `mp_preapproval_id` en tabla `profiles` o `subscriptions` cuando se crea, y verificar que pertenece al usuario autenticado antes de cancelar. Requiere migración de DB. |
| Tabla `subscriptions` con schema Stripe no migrada a MP | Baja | La tabla existe con columnas `stripe_*` en desuso. El plan se trackea en `profiles.plan`. Si se implementa tracking de suscripción MP, considerar agregar `mp_preapproval_id` a `profiles` o migrar `subscriptions`. |
| Token Vercel en modo LIVE no verificable | Baja | El token en Vercel está encrypted — no se puede confirmar si es TEST o LIVE desde CLI. Verificar manualmente en Vercel UI antes de primer deploy real con pagos. |

---

## 10. Cambios realizados

| Archivo | Cambio |
|---|---|
| `src/app/api/payments/checkout/route.ts` | Reemplazado fallback `https://www.tusistema.com` por validación obligatoria de `APP_URL` — retorna 500 con mensaje seguro si falta |

---

## 11. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 9 warnings pre-existentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 45 páginas |

---

## 12. Seguridad

| Check | Estado |
|---|---|
| `MP_ACCESS_TOKEN` impreso en logs o respuestas | NO |
| `MP_ACCESS_TOKEN` en código (hardcodeado) | NO |
| `NEXT_PUBLIC_MP_ACCESS_TOKEN` existe | NO |
| Secretos en diff de commit | NO |
| `.env.local` trackeado en git | NO |
| `.env` trackeado en git | NO |
| `.vercel` trackeado en git | NO |
| `.claude/settings.local.json` en commit | NO |
| Cobro real ejecutado | NO |
| Push al remoto | NO |

---

## 13. Veredicto

| Aspecto | Estado |
|---|---|
| Variables configuradas (local + Vercel) | ✅ |
| Token en modo TEST local | ✅ |
| Checkout auditado y corregido | ✅ |
| Webhook funcional con fallback seguro | ✅ |
| Gating Free/Pro/Premium completo | ✅ |
| Billing page muestra datos reales de DB | ✅ |
| Listo para sandbox controlado | ✅ |
| Listo para producción real | ⚠️ Pendiente verificar token LIVE en Vercel y HMAC webhook |

**MercadoPago está listo para prueba sandbox controlada.** Para go-live real, se requiere:
1. Confirmar que `MP_ACCESS_TOKEN` en Vercel es token LIVE (no TEST).
2. Implementar verificación HMAC en webhook (`MP_WEBHOOK_SECRET`).
3. Guardar `mp_preapproval_id` en DB para verificar propiedad en `cancel/route.ts`.

---

## 14. Próximo paso recomendado

**Prueba sandbox manual:**
1. Asegurarse de que `APP_URL=https://profeaplus.vercel.app` en Vercel Production.
2. Con cuenta MP TEST, ir a `/app/billing` en producción, hacer clic en "Actualizar a Pro".
3. Completar flujo con tarjeta de prueba MP (sin cargo real).
4. Verificar que el webhook llega y que `profiles.plan` cambia a `"pro"`.
5. Verificar en `/app/billing` que el plan muestra "Pro".

**Próximo prompt sugerido:** Agregar `mp_preapproval_id` a `profiles` y verificar propiedad en `cancel/route.ts` + implementar HMAC webhook.

---

*Generado por PROMPT 11.7 — 2026-05-10*
