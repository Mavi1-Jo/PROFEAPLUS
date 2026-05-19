# Profe A+ — Integración Créditos IA en Mensajes

**Fecha:** 2026-05-19
**Estado:** ✅ Integrado con fallback legacy
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_ENGINE_REPORT.md`

---

## 1. Objetivo

Integrar el motor de Créditos IA en la primera acción IA de bajo riesgo: generación de mensajes a apoderados. La integración es gradual con fallback automático al sistema legacy si la migración de BD no está aplicada todavía.

---

## 2. Archivos modificados

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/lib/ai-credit-guard.ts` | Nuevo | Helper `runWithAiCredits` con fallback legacy |
| `src/app/actions/messages.ts` | Modificado | Las 3 funciones generadoras usan el helper |

**No modificados:**
- `src/lib/usage.ts` — sigue operativo, usado internamente por el helper
- `src/lib/plans.ts` — sin cambios
- `src/lib/credits.ts` — sin cambios
- Todas las demás acciones IA — sin cambios
- MercadoPago — sin cambios
- UI billing — sin cambios

---

## 3. Helper runWithAiCredits

**Archivo:** `src/lib/ai-credit-guard.ts`

Función genérica que envuelve cualquier llamada IA con el ciclo completo de créditos:

```typescript
export async function runWithAiCredits<T>(input: {
  userId: string;
  operationType: string;     // operation type en ai_operation_catalog
  legacyEventType: string;   // event type en usage_events (sistema legacy)
  mode?: CreditMode;
  metadata?: Record<string, unknown>;
  execute: () => Promise<T>; // callback con la llamada IA real
}): Promise<RunWithAiCreditsResult<T>>
```

**Retorno:**
```typescript
type RunWithAiCreditsResult<T> = {
  result: T;
  credits: {
    engine: "credits" | "legacy";
    reservationId?: string;
    estimatedCredits?: number;
    finalCredits?: number;
    balanceAfter?: number;
  };
};
```

---

## 4. Fallback legacy

El helper detecta si el motor de créditos no está disponible (migración no aplicada) verificando si el error es un `CreditError` distinto de `INSUFFICIENT_CREDITS`.

**Cuando hace fallback:**
- `INVALID_OPERATION_TYPE` — tabla `ai_operation_catalog` no existe todavía
- `CREDIT_ENGINE_ERROR` — RPC `profea_reserve_credits` no existe todavía
- Cualquier otro `CreditError` — error inesperado del motor

**Cuando NO hace fallback:**
- `INSUFFICIENT_CREDITS` — el motor está disponible pero el usuario no tiene saldo → error amigable

**Flujo legacy:**
1. `assertWithinPlanLimit(userId, legacyEventType, 1)` — valida límite de plan
2. `execute()` — llamada IA
3. `recordUsageEvent(userId, legacyEventType, 1)` — registra consumo

---

## 5. Flujo reserve/commit/refund

```
[generateMessage / generateMessageFromTask / generateMessageFromAlert]
  ↓
runWithAiCredits({ operationType, legacyEventType, execute })
  ↓
  Phase 1: estimateCredits(operationType) → reserveCredits(...)
    Si INSUFFICIENT_CREDITS → Error amigable al usuario
    Si CreditError (otro) → fallback legacy
    Si error no-CreditError → rethrow
  ↓
  Phase 2: execute() [llamada a Gemini + JSON.parse]
    Si falla → refundCredits(reservationId, "generation_failed")
    Si falla → rethrow error original (UI ve error de generación IA)
  ↓
  Phase 3: commitCredits(reservationId)
    Si falla commit → log + reserva expira en 15 min
  ↓
  return { result, credits: { engine: "credits", ... } }
```

---

## 6. Operaciones mapeadas

| Función | operationType | legacyEventType |
|---|---|---|
| `generateMessage` | `generate_message_short` | `generate_message` |
| `generateMessageFromTask` | `generate_message_task` | `generate_message` |
| `generateMessageFromAlert` | `generate_message_alert` | `generate_message` |

Todos los tipos están sembrados en `ai_operation_catalog` (migración `20260518000000`):
- Rango: 5–12 créditos
- Estimación: 8 créditos
- Sin modo ahorro
- Tier: cheap

---

## 7. Mensajes de error al usuario

| Situación | Mensaje |
|---|---|
| Sin créditos (motor activo) | "No tienes Créditos IA suficientes para esta operación. Puedes revisar tu saldo, cambiar a modo ahorro o recargar Créditos IA." |
| Límite de plan (fallback legacy) | "Has alcanzado el límite de uso de IA de tu plan. Puedes esperar al próximo ciclo o mejorar tu plan." |
| IA falla | Error original (vacío, timeout, JSON inválido) — refund automático |

No se expone al usuario: `INSUFFICIENT_CREDITS`, `CREDIT_ENGINE_ERROR`, `RPC failed`, `relation does not exist`.

---

## 8. Qué NO se integró todavía

| Módulo | Archivo | Estado |
|---|---|---|
| Informes | `src/app/actions/report.ts` | Sin cambios |
| Recursos pedagógicos | `src/app/actions/resources.ts` | Sin cambios |
| Banco de preguntas | `src/app/actions/question-bank.ts` | Sin cambios |
| Reforzamiento | `src/app/actions/reinforcement.ts` | Sin cambios |
| Revisión pedagógica | `src/app/actions/quality-checks.ts` | Sin cambios |
| Documentos institucionales | `src/app/actions/institutional-documents.ts` | Sin cambios |
| Resumen semanal | `src/app/actions/weekly-summary.ts` | Sin cambios |
| Webhook MP | `src/app/api/payments/*` | Sin cambios |
| UI global créditos | — | Sin cambios |

---

## 9. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ 49 rutas, 0 errores | 2026-05-19 |

---

## 10. Próximo prompt

**PROMPT 4.X — Integrar créditos en otras acciones IA**

Orden recomendado:
1. `quality-checks.ts` — barato, sin side effects
2. `reinforcement.ts` — medio
3. `report.ts` — costoso, LangGraph
4. `resources.ts`, `question-bank.ts`
5. `weekly-summary.ts`, `institutional-documents.ts`

El helper `runWithAiCredits` está listo para reutilizar en todos estos módulos.

---

---

## Corrección PROMPT 4.1

- **Fallback legacy** limitado a `CREDIT_ENGINE_UNAVAILABLE` (migración no aplicada). Ya no cae silenciosamente a legacy ante cualquier `CreditError`.
- **`INVALID_OPERATION_TYPE`** (typo en operationType o tabla vacía) → error técnico amigable, no fallback legacy.
- **`estimateCredits`** ahora distingue: tabla inexistente → `CREDIT_ENGINE_UNAVAILABLE`; PGRST116 (0 rows) → `INVALID_OPERATION_TYPE`; otros errores Supabase → `mapRpcError`.
- **`isSupabaseMissingCreditSchemaError`** helper en `credits.ts` detecta patrones de migración no aplicada (`does not exist`, `PGRST202`, `42P01`, `42883`, nombres de tablas/funciones del motor).
- **`mapRpcError`** ahora detecta errores de esquema/función inexistente y retorna `CREDIT_ENGINE_UNAVAILABLE` en lugar de `CREDIT_ENGINE_ERROR` genérico.
- **Commit fallido después de IA exitosa**: intenta `refundCredits`; si refund funciona, lanza error (usuario reintenta sin perder créditos); si refund también falla, lanza error crítico. No quedan reservas silenciosas pendientes.
- Mensajes sigue siendo el único módulo integrado.

*Validado por PROMPT 4.1 — 2026-05-19*
