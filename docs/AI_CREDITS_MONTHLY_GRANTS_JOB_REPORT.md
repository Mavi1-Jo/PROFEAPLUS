# Profe A+ — Grants Mensuales Créditos IA (Cron Job)

**Fecha:** 2026-05-20
**Estado:** ✅ Implementado (sin activar en Vercel)
**Reporte anterior:** `docs/AI_CREDITS_HISTORY_UI_REPORT.md`

---

## 1. Objetivo

Renovar créditos IA mensuales para todos los usuarios con plan activo (non-free) al inicio de cada mes. El proceso es idempotente y seguro para ejecutarse múltiples veces.

---

## 2. Archivos creados

| Archivo | Rol |
|---|---|
| `src/lib/ai-credits-monthly-grants.ts` | Helper server-only con `runMonthlyAiCreditGrants()` |
| `src/app/api/cron/ai-credits/monthly-grants/route.ts` | Endpoint HTTP (GET + POST) con autenticación `CRON_SECRET` |

### No se modificó

- `.env.local` — no toca ni lee ni escribe
- Migraciones SQL — sin cambios
- Webhook MercadoPago — sin cambios
- Módulos IA — sin cambios
- `plans.ts` — sin cambios

---

## 3. Lógica del helper (`runMonthlyAiCreditGrants`)

```
1. isAiCreditsEnforcementEnabled() === false → retorna { ok:true, enforcementEnabled:false, ...zeros }
2. Consulta profiles WHERE plan != 'free' LIMIT min(input.limit ?? 100, 500)
3. Para cada usuario:
   a. dryRun=true → skipped++ (sin grant real)
   b. ensureMonthlyCreditsForUser(userId)
      - ok=true, granted=true  → granted++
      - ok=true, granted=false → skipped++ (ya otorgado este período)
      - ok=false               → skipped++
      - throw                  → failed++, error registrado
4. Un fallo individual no aborta el batch
5. Retorna resumen agregado
```

### Idempotencia

`ensureMonthlyCreditsForUser` → `grantMonthlyCredits` usa `INSERT ... ON CONFLICT DO NOTHING` con UNIQUE en `(user_id, period_year, period_month)`. Seguro ejecutar múltiples veces al mes.

---

## 4. Endpoint (`/api/cron/ai-credits/monthly-grants`)

### Métodos

- `GET` — usado por Vercel Cron (llamada automática mensual)
- `POST` — para invocación manual/testing

### Autenticación

```
Authorization: Bearer <CRON_SECRET>
```

| Condición | Respuesta |
|---|---|
| `CRON_SECRET` no configurado en env | `500 { ok: false, error: "cron_not_configured" }` |
| Token ausente o incorrecto | `401 { ok: false, error: "unauthorized" }` |
| Token correcto | Ejecuta el job |

### Parámetros opcionales (query string)

| Parámetro | Default | Descripción |
|---|---|---|
| `?dryRun=true` | `false` | Escanea candidatos pero no otorga créditos |
| `?limit=N` | `100` | Máximo usuarios a procesar (hard cap 500 en helper) |

### Respuesta (200 OK)

```json
{
  "ok": true,
  "enforcementEnabled": true,
  "dryRun": false,
  "scanned": 47,
  "granted": 42,
  "skipped": 4,
  "failed": 1,
  "errorCount": 1
}
```

**No se devuelven**: user IDs, secretos, tokens, ni detalles de errores individuales.

---

## 5. Seguridad

| Regla | Implementación |
|---|---|
| Endpoint solo accesible con secreto server-side | `CRON_SECRET` comparado con `Authorization: Bearer` header |
| Sin exposición de secretos en respuesta | JSON no incluye tokens, claves, ni user IDs |
| Sin aceptar `userId` arbitrario desde query | Los candidatos salen exclusivamente de `profiles WHERE plan != 'free'` |
| Sin ejecutar si enforcement desactivado | Guard en helper: retorna en `isAiCreditsEnforcementEnabled() === false` |
| Sin grants para usuarios free | Query filtra `plan != 'free'`; `ensureMonthlyCreditsForUser` también lo rechaza |
| Batch capeado | `Math.min(input.limit ?? 100, 500)` — evita timeouts Vercel |
| Un fallo no aborta el lote | Try/catch por usuario; errores agregados en `errors[]` |

---

## 6. Activación en Vercel (pendiente — fuera de PROMPT 9)

Para activar el cron mensual se requiere agregar a `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/cron/ai-credits/monthly-grants",
      "schedule": "0 6 1 * *"
    }
  ]
}
```

Y configurar la variable de entorno `CRON_SECRET` en el dashboard de Vercel.

**Esto NO se hizo en PROMPT 9.** Se documenta aquí como referencia para cuando sea el momento de activar.

---

## 7. Prueba manual (sin deploy)

```bash
# Con enforcement habilitado en .env.local (AI_CREDITS_ENFORCEMENT_ENABLED=true):
curl -X POST http://localhost:3000/api/cron/ai-credits/monthly-grants \
  -H "Authorization: Bearer <tu-CRON_SECRET>" \
  "?dryRun=true&limit=10"
```

---

## 8. Validaciones

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores | 2026-05-20 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-20 |
| `npm run build` | ✅ compilado sin errores | 2026-05-20 |

---

## 9. Próximo prompt

**PROMPT 10 — QA global con sandbox MercadoPago**

Probar el flujo completo: checkout de recarga → pago en sandbox → webhook → créditos aplicados → historial visible → renovación mensual vía cron.

---

*Generado por PROMPT 9 — Grants mensuales cron — 2026-05-20*

---

## Corrección PROMPT 9.1

- `resolveUserCreditPlan(userId)` ahora consulta `profiles.user_id`, alineado con el esquema real.
- Esto permite que `ensureMonthlyCreditsForUser(userId)` resuelva correctamente el plan activo antes de otorgar créditos mensuales.
- El job mensual mantiene idempotencia y batch limitado.
- Mapping ampliado: `essential/basic/starter → aula`, `professional → avanza`, `power/full → potencia`.
