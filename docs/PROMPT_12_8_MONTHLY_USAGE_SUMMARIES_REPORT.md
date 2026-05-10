# PROFEA A+ — PROMPT 12.8: monthly_usage_summaries y agregación de usage_events

**Fecha:** 2026-05-09  
**Estado:** ✅ Implementado  
**Basado en:** PROMPT 12.7 + 12.7B (retención dry-run completo)

---

## 1. Objetivo

Crear tabla `monthly_usage_summaries` e infraestructura segura para comprimir el detalle de `usage_events` en resúmenes mensuales, sin eliminar el detalle aún. Preparación para escala: cuando haya 1.000+ docentes, `usage_events` tendría 200.000+ filas nuevas por mes.

---

## 2. Auditoría previa de usage_events

| Elemento | Resultado |
|---|---|
| Columnas reales | `id, user_id, event_type (text), units (int default 1), meta (jsonb nullable), created_at` |
| Registro de uso | `recordUsageEvent()` en `src/lib/usage.ts` — insert tras IA exitosa |
| Billing/limits | `getMonthlyUsage()` suma `units` del mes actual; `consumeUsageOrThrow()` verifica límite de plan |
| RLS actual | SELECT: `auth.uid() = user_id` · INSERT: `auth.uid() = user_id` |
| Índices | `(user_id, created_at DESC)` · `(user_id, event_type, created_at DESC)` |
| Retención 12.7 | 90 días — dry-run listo, ejecución real pendiente |

**Nota clave:** `getMonthlyUsage()` usa `created_at` del mes en curso, siempre desde `usage_events` en vivo. Las métricas de billing no dependen de `monthly_usage_summaries` — la nueva tabla es para análisis y futura compactación, no para reemplazar billing.

---

## 3. Tabla creada

**Archivo de migración:** `supabase/migrations/20260509110000_monthly_usage_summaries.sql`

```sql
create table if not exists public.monthly_usage_summaries (
  id                  uuid        primary key default gen_random_uuid(),
  user_id             uuid        not null references auth.users(id) on delete cascade,
  month_start         date        not null,   -- CHECK: primer día del mes
  event_type          text        not null,
  event_count         integer     not null default 0 check (event_count >= 0),
  total_units         integer     not null default 0 check (total_units >= 0),
  first_event_at      timestamptz,
  last_event_at       timestamptz,
  source_event_count  integer     not null default 0,
  aggregation_version integer     not null default 1,
  metadata            jsonb       not null default '{}',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint monthly_usage_summaries_month_start_check check (month_start = date_trunc('month', month_start)::date),
  constraint monthly_usage_summaries_unique unique (user_id, month_start, event_type)
);
```

---

## 4. RLS y seguridad

| Check | Estado |
|---|---|
| RLS habilitado | ✅ |
| Política SELECT: usuario lee solo sus propios resúmenes | ✅ `auth.uid() = user_id` |
| No INSERT/UPDATE/DELETE policy para usuarios normales | ✅ (solo service_role puede escribir) |
| Funciones preview/aggregate revocadas de public/anon/authenticated | ✅ |
| Funciones concedidas solo a service_role | ✅ |
| Trigger `updated_at` | ✅ `set_monthly_usage_summaries_updated_at` |

---

## 5. Funciones SQL

### `preview_monthly_usage_aggregation(p_before_month date)` — STABLE, sin escritura

Retorna: `month_start, event_type, user_count, event_count, total_units, first_event_at, last_event_at`

Agrupa por mes y tipo de evento todos los `usage_events` anteriores a `p_before_month`. No escribe nada.

### `aggregate_monthly_usage_summaries(p_before_month date)` — VOLATILE, upsert idempotente

Inserta o actualiza `monthly_usage_summaries` por el grupo `(user_id, month_start, event_type)`.
- `ON CONFLICT DO UPDATE` — idempotente, seguro de re-ejecutar.
- No borra `usage_events`.
- Retorna `affected_rows`.

### Permisos

```sql
revoke all on function public.preview_monthly_usage_aggregation(date) from public, anon, authenticated;
revoke all on function public.aggregate_monthly_usage_summaries(date) from public, anon, authenticated;
grant execute on function public.preview_monthly_usage_aggregation(date) to service_role;
grant execute on function public.aggregate_monthly_usage_summaries(date) to service_role;
```

---

## 6. Helper TypeScript

**Archivo:** `src/lib/monthly-usage-aggregation.ts`

| Exportación | Descripción |
|---|---|
| `MonthlyUsageAggregationPreviewRow` | Tipo de fila de preview |
| `MonthlyUsageAggregationResult` | Tipo de resultado de agregación |
| `getDefaultAggregationBeforeMonth()` | Fecha ISO del primer día del mes en curso (UTC) |
| `formatAggregationMonth(dateStr)` | Formatea para display en es-CL |
| `summarizePreviewRows(rows)` | Totales: eventos, unidades, meses, tipos |

---

## 7. Server Actions admin-only

**Archivo:** `src/app/actions/monthly-usage-aggregation.ts`

| Acción | Auth | Descripción |
|---|---|---|
| `previewMonthlyUsageAggregation({ beforeMonth? })` | `requireAdmin()` | RPC `preview_monthly_usage_aggregation` — solo lectura |
| `runMonthlyUsageAggregation({ beforeMonth?, confirm })` | `requireAdmin()` | RPC `aggregate_monthly_usage_summaries` — upsert idempotente |

- `beforeMonth` validado como `YYYY-MM-DD` y normalizado a primer día del mes.
- `runMonthlyUsageAggregation` requiere `confirm: "RUN_MONTHLY_USAGE_AGGREGATION"`.
- Ambas capturan errores de migración faltante con mensaje específico.
- Solo retornan conteos y fechas — sin user_id, emails ni contenido.

---

## 8. UI admin

**Ruta:** `/app/admin/configuracion`  
**Sección:** "Agregación mensual de uso"

Muestra en page load (Server Component):
- Aviso informativo de qué hace la agregación y hasta qué fecha
- 4 stats: eventos totales, unidades totales, meses distintos, tipos de evento
- Tabla: Mes | Tipo de evento | Eventos | Unidades
- Texto al pie: "La ejecución real de agregación está deshabilitada en esta interfaz"
- Si falla (migración no aplicada): card de error claro con hint

No se expone botón de ejecución real en UI.

---

## 9. Migración y db push

| Elemento | Estado |
|---|---|
| Migración `20260509110000_monthly_usage_summaries.sql` | ✅ Creada |
| `db push` ejecutado | ✅ Aplicada al remoto |
| Tabla en remote | ✅ |
| Funciones en remote | ✅ |
| Grants service_role | ✅ |

---

## 10. Idempotencia

| Prueba | Resultado |
|---|---|
| Preview funciona | ✅ (RPC `preview_monthly_usage_aggregation` ejecutable desde service_role) |
| Agregación real ejecutada | NO — disponible en código, no disparada |
| `usage_events` borrados | NO |
| Idempotencia garantizada | ✅ `ON CONFLICT DO UPDATE` — re-ejecutar da mismo resultado |

---

## 11. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) |
| `npm run build` | ✅ 45 páginas |
| `npx supabase migration list` | ✅ `20260509110000` aparece en Local y Remote |

---

## 12. Seguridad

| Check | Estado |
|-------|--------|
| Secretos detectados | Ninguno |
| `.env.local` trackeado | NO |
| `.env` trackeado | NO |
| `supabase/.temp` trackeado | NO |
| `.claude/settings.local.json` en commit | NO |
| DELETE sobre `usage_events` | NO |
| Funciones accesibles por anon/authenticated | NO |
| Datos personales expuestos en preview | NO |
| Limpieza real ejecutada | NO |
| Storage activado | NO |
| Embeddings activados | NO |
| Push de código | NO |

---

## 13. Próximo paso recomendado

**PROMPT 11.8 — Verificar DATABASE_URL Vercel + LangGraph**

O bien, si se desea continuar el roadmap de costos:

**PROMPT 12.9 — Activar ejecución real de retención y agregación**

Crear endpoint admin cron (GitHub Actions o Vercel cron) que ejecute:
1. `runMonthlyUsageAggregation` para meses anteriores al corriente.
2. `runDataRetentionCleanup` para eliminar eventos detallados > 90 días.

Esto completa el ciclo: agregar → confirmar → eliminar detalle.

*Generado por PROMPT 12.8 — 2026-05-09*
