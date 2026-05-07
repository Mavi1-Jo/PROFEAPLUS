# PROFEA — Reporte PROMPT 5: Fix AI Usage Limits

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit aplicado:** ver sección 5

---

## 1. Problema identificado

Cuatro módulos de server actions registraban consumo IA con inserts directos a `usage_events` en lugar del helper `recordUsageEvent()`, generando inconsistencia de mantenimiento. El helper centralizado garantiza comportamiento uniforme (logging de errores, columnas correctas, extensibilidad).

---

## 2. Auditoría previa al fix

| Archivo | Patrón previo | Correcto |
|---------|--------------|---------|
| `src/app/actions/report.ts` | `recordUsageEvent()` | ✅ Ya correcto |
| `src/app/actions/grading.ts` | `supabase.from("usage_events").insert(...)` | ❌ Directo |
| `src/app/actions/memory.ts` | `supabase.from("usage_events").insert(...)` | ❌ Directo |
| `src/app/actions/style.ts` | `supabase.from("usage_events").insert(...)` | ❌ Directo |
| `src/app/actions/messages.ts` | `supabase.from("usage_events").insert(...)` x3 | ❌ Directo |
| `src/app/actions/questions.ts` | `recordUsageEvent()` | ✅ Ya correcto |
| `src/app/actions/resources.ts` | `recordUsageEvent()` | ✅ Ya correcto |
| `src/app/actions/reinforcement.ts` | `recordUsageEvent()` | ✅ Ya correcto |
| `src/app/actions/quality.ts` | `recordUsageEvent()` | ✅ Ya correcto |
| `src/app/actions/documents.ts` | `recordUsageEvent()` | ✅ Ya correcto |

**Nota:** Todos los inserts directos usaban columna `units: 1` (columna correcta del schema). No existía columna `count`. El bug era de consistencia de patrón, no de datos.

---

## 3. Cambios aplicados

### `src/lib/usage.ts`
- `recordUsageEvent` ahora acepta parámetro opcional `meta?: Record<string, unknown>` para preservar metadatos (modelo, tipo, origen).

### `src/app/actions/memory.ts`
- Import actualizado: `{ assertWithinPlanLimit, recordUsageEvent }`
- Insert directo en línea 98 reemplazado por: `await recordUsageEvent(user.id, "generate_memory", 1, { model, student_id })`

### `src/app/actions/style.ts`
- Import actualizado: `{ assertWithinPlanLimit, recordUsageEvent }`
- Insert directo en línea 81 reemplazado por: `await recordUsageEvent(user.id, "generate_style", 1, { model })`

### `src/app/actions/grading.ts`
- Import actualizado: `{ assertWithinPlanLimit, recordUsageEvent }`
- Insert directo en línea 126 reemplazado por: `await recordUsageEvent(user.id, "generate_grading")`

### `src/app/actions/messages.ts`
- Import actualizado: `{ assertWithinPlanLimit, recordUsageEvent }`
- 3 inserts directos reemplazados:
  - `generateMessage` → `recordUsageEvent(..., { model, message_type, tone })`
  - `generateMessageFromTask` → `recordUsageEvent(..., { model, source: "task", task_type })`
  - `generateMessageFromAlert` → `recordUsageEvent(..., { model, source: "alert", alert_type })`

---

## 4. Schema de referencia

```sql
CREATE TABLE public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  units int NOT NULL DEFAULT 1,
  meta jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

Columna: `units` (no `count`). El campo `meta` es `jsonb` opcional — ahora se pasa desde todos los módulos.

---

## 5. Validaciones post-fix

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 33 rutas compiladas |
| Grep `usage_events.*insert` en `src/app/actions/` | ✅ 0 resultados |

---

## 6. Seguridad

| Ítem | Estado |
|------|--------|
| `.env.local` trackeado | No ✅ |
| Credenciales en código | 0 ✅ |
| Inserts directos a DB de usage | 0 ✅ (unificado en helper) |
