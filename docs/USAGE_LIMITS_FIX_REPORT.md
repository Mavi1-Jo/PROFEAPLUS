# PROFEA — Reporte de corrección: Sistema de límites de uso IA

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Tipo:** Corrección crítica de seguridad y costos  
**Commit:** `fix: enforce AI usage limits consistently`

---

## Problema encontrado

Se detectaron dos bugs simultáneos que dejaban el sistema de límites de uso IA **completamente inoperante** en 6 de los 11 módulos con generación IA:

### Bug 1 — Campo incorrecto en `usage_events` (columna `count` vs `units`)

La tabla `usage_events` (migración `20260307000000_init.sql`) define:

```sql
units int NOT NULL DEFAULT 1
```

Sin embargo, 6 acciones IA insertaban el evento con `count: 1` (campo inexistente en la tabla).  
PostgREST silencia el error o inserta con el DEFAULT — en ambos casos, el evento se registra con `units = 1` por DEFAULT, pero la intención explícita se perdía y el comportamiento era frágil e invisible.

### Bug 2 — Retorno de `assertWithinPlanLimit` ignorado (límite nunca bloqueaba)

`assertWithinPlanLimit` retorna `Promise<boolean>`. Las 6 acciones afectadas hacían:

```typescript
await assertWithinPlanLimit(user.id, "generate_...", 1); // resultado descartado
// → la IA se generaba siempre, sin importar el límite
```

La combinación de ambos bugs significaba: **el límite no se aplicaba y el consumo tampoco se registraba correctamente**.

---

## Archivos auditados

| Archivo | Estado antes | Problema |
|---|---|---|
| `src/lib/usage.ts` | Correcto (lógica) | Sin helpers centralizados |
| `src/app/actions/institutional-documents.ts` | **Bug 1 + Bug 2** | `count: 1`, sin check |
| `src/app/actions/quality-checks.ts` | **Bug 1 + Bug 2** | `count: 1`, sin check |
| `src/app/actions/question-bank.ts` | **Bug 1 + Bug 2** | `count: 1`, sin check |
| `src/app/actions/reinforcement.ts` | **Bug 1 + Bug 2** | `count: 1`, sin check |
| `src/app/actions/resources.ts` | **Bug 1 + Bug 2** | `count: 1`, sin check |
| `src/app/actions/weekly-summary.ts` | **Bug 1 + Bug 2** | `count: 1`, sin check |
| `src/app/actions/grading.ts` | ✅ Correcto | `units: 1`, chequea `canGenerate` |
| `src/app/actions/memory.ts` | ✅ Correcto | `units: 1`, chequea `canGenerate` |
| `src/app/actions/messages.ts` | ✅ Correcto | `units: 1`, chequea `canGenerate` (×3) |
| `src/app/actions/report.ts` | ✅ Correcto | `units: 1`, chequea `canGenerate` |
| `src/app/actions/style.ts` | ✅ Correcto | `units: 1`, chequea `canGenerate` |

---

## Columna real en `usage_events`

```sql
-- src: supabase/migrations/20260307000000_init.sql
CREATE TABLE public.usage_events (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text        NOT NULL,
  units      int         NOT NULL DEFAULT 1,   -- ← columna correcta
  meta       jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

**Columna correcta: `units` (no `count`).**

---

## Eventos IA detectados

| Evento | Módulo | Estado final |
|---|---|---|
| `generate_institutional_document` | institutional-documents.ts | ✅ Corregido |
| `run_quality_check` | quality-checks.ts | ✅ Corregido |
| `generate_question_bank` | question-bank.ts | ✅ Corregido |
| `generate_reinforcement_suggestion` | reinforcement.ts | ✅ Corregido |
| `generate_teaching_resource` | resources.ts | ✅ Corregido |
| `generate_weekly_summary` | weekly-summary.ts | ✅ Corregido |
| `generate_grading` | grading.ts | ✅ Ya correcto |
| `generate_memory` | memory.ts | ✅ Ya correcto |
| `generate_message` | messages.ts | ✅ Ya correcto |
| `generate_report` | report.ts | ✅ Ya correcto |
| `generate_style` | style.ts | ✅ Ya correcto |

---

## Cambios realizados

### `src/lib/usage.ts` — Dos helpers nuevos

```typescript
// Verifica el límite y lanza si fue superado. Llamar ANTES de invocar la IA.
export async function consumeUsageOrThrow(
  userId: string,
  eventType: string,
  units = 1
): Promise<void>

// Registra el consumo real. Llamar solo DESPUÉS de que la generación IA fue exitosa.
export async function recordUsageEvent(
  userId: string,
  eventType: string,
  units = 1
): Promise<void>
```

### Patrón corregido en los 6 archivos afectados

**Antes (roto):**
```typescript
import { assertWithinPlanLimit } from "@/lib/usage";

await assertWithinPlanLimit(user.id, "generate_...", 1); // sin verificar retorno

// ... generación IA ...

await supabase.from("usage_events").insert({
  user_id: user.id,
  event_type: "generate_...",
  count: 1,           // ← campo incorrecto
});
```

**Después (correcto):**
```typescript
import { consumeUsageOrThrow, recordUsageEvent } from "@/lib/usage";

await consumeUsageOrThrow(user.id, "generate_...", 1); // lanza si límite superado

// ... generación IA ...

await recordUsageEvent(user.id, "generate_..."); // registra units: 1 en columna correcta
```

---

## Acciones IA protegidas (estado final)

| Acción IA | Bloquea antes de generar | Registra uso correcto |
|---|---|---|
| generate_institutional_document | ✅ Sí (lanza) | ✅ `units: 1` |
| run_quality_check | ✅ Sí (lanza) | ✅ `units: 1` |
| generate_question_bank | ✅ Sí (lanza) | ✅ `units: 1` |
| generate_reinforcement_suggestion | ✅ Sí (lanza) | ✅ `units: 1` |
| generate_teaching_resource | ✅ Sí (lanza) | ✅ `units: 1` |
| generate_weekly_summary | ✅ Sí (lanza) | ✅ `units: 1` |
| generate_grading | ✅ Sí (retorna error) | ✅ `units: 1` |
| generate_memory | ✅ Sí (retorna error) | ✅ `units: 1` |
| generate_message (×3) | ✅ Sí (retorna error) | ✅ `units: 1` |
| generate_report | ✅ Sí (retorna error) | ✅ `units: 1` |
| generate_style | ✅ Sí (retorna error) | ✅ `units: 1` |

---

## Validaciones ejecutadas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ Sin errores |
| `npm run build` | ✅ Build exitoso |
| `npm test` (tsc --noEmit) | ✅ Sin errores de tipos |

---

## Riesgos pendientes

- Los planes (`free: 10`, `pro: 200`, `premium: 600`) no están segmentados por tipo de evento. Un usuario free puede gastar sus 10 créditos en cualquier combinación de módulos. Esto es intencional según el diseño actual.
- `assertWithinPlanLimit` sigue siendo exportado para usos existentes correctos (grading, memory, messages, report, style), ya que esos módulos manejan el retorno booleano explícitamente.
- La función `recordUsageEvent` logea en `console.error` si el insert falla, pero no lanza excepción. Esto es intencional: un fallo de registro no debe revertir una generación ya completada.
