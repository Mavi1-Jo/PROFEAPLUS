# PROMPT 14.5A — Hardening análisis IA Planificación mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Auditar y corregir riesgos de seguridad, exposición de errores técnicos al usuario, consistencia de Créditos IA y robustez del flujo IA + escritura de semanas en `monthly_plan_weeks` antes de avanzar a PROMPT 14.6.

---

## 2. Auditoría previa

| Check | Resultado antes del fix | Decisión |
|---|---|---|
| `err.message` expuesto en UI (botón) | ❌ línea 71 en `monthly-plan-analyze-button.tsx` | Corregido → mensaje fijo |
| `err.message` en outer catch de action | ⚠️ seguro solo si internos son controlados | Mantenido; todos los throws internos se fijaron |
| `insertError.message` crudo en throw | ❌ línea 817 del execute callback | Corregido → mensaje controlado |
| Gemini API errors sin wrap | ❌ sin try/catch alrededor del call | Corregido → try/catch con mensaje controlado |
| `JSON.parse` sin try/catch | ❌ SyntaxError técnico posible | Corregido → try/catch con mensaje controlado |
| 0 semanas devueltas por IA | ❌ delete sin insert, plan sin semanas | Corregido → throw con mensaje controlado |
| Cap a `plan.weeks_count` | ❌ sin límite si IA devuelve más semanas | Corregido → `rawWeeks.slice(0, plan.weeks_count)` |
| Pre-flight semanas bloqueadas | ❌ podría borrar semanas aprobadas/generadas | Corregido → query count + return early |
| creditMode UI/backend | ✅ `selectedMode` consistente en todos los componentes | Sin cambios necesarios |
| runWithAiCredits refund ante throw en execute | ✅ `throw` en execute → refund correcto por diseño | Sin cambios necesarios |
| Logs de documento curricular | ✅ solo `console.error` sin contenido | Sin cambios necesarios |
| Logs de prompt completo | ✅ no se loggea el prompt | Sin cambios necesarios |
| Ownership checks | ✅ `.eq("user_id", user.id)` en todas las queries | Sin cambios necesarios |
| service role | ✅ no usado | Sin cambios necesarios |
| getSession() | ✅ no usado, solo getUser() | Sin cambios necesarios |

---

## 3. Correcciones realizadas

| Archivo | Cambio |
|---|---|
| `src/app/actions/monthly-planning.ts` | Pre-flight: bloquea regeneración si hay semanas en `approved/generated/in_use/completed` |
| `src/app/actions/monthly-planning.ts` | Wrap del call `ai.models.generateContent` en try/catch con mensaje controlado |
| `src/app/actions/monthly-planning.ts` | Wrap de `JSON.parse` en try/catch con mensaje controlado |
| `src/app/actions/monthly-planning.ts` | Validación de 0 semanas: throw con mensaje controlado |
| `src/app/actions/monthly-planning.ts` | Cap a `plan.weeks_count`: `rawWeeks.slice(0, plan.weeks_count)` |
| `src/app/actions/monthly-planning.ts` | `throw new Error(insertError.message)` → `throw new Error("No pudimos guardar el mapa mensual...")` |
| `src/app/actions/monthly-planning.ts` | Comentario inline documenta la limitación transaccional del patrón delete+insert |
| `src/components/monthly-planning/monthly-plan-analyze-button.tsx` | `toast.error(err.message)` → `toast.error("No pudimos analizar el documento. Intenta nuevamente.")` + `console.error` seguro |

---

## 4. Créditos IA

- **Operation type**: `monthly_planning_analyze_document`
- **Mode UI/backend consistente**: `selectedMode` (estado React) fluye a `AiCreditModeSelector`, `AiCreditEstimateBox`, `AiCreditConfirmationDialog` y a `analyzeMonthlyPlanDocument({ creditMode: selectedMode })`. ✅ Imposible que UI muestre Ahorro y backend cobre Estándar.
- **Refund ante error**: Todos los errores dentro del callback `execute` lanzan `throw` → `runWithAiCredits` intercepta, llama `refundCredits`, luego rethrow. Los mensajes en los throw son controlados. ✅
- **Saldo insuficiente**: `runWithAiCredits` lanza `"No tienes Créditos IA suficientes..."` (user-friendly). Llega al outer catch → `err.message` → `result.error` → `toast.error(result.error)` en botón. ✅

---

## 5. Seguridad de datos

- **Documento curricular loggeado**: No. `docText` (slice de content_text) solo se usa en el prompt; no se imprime.
- **Prompt completo loggeado**: No.
- **Respuesta IA completa loggeada**: No. Solo se parsea; no se imprime.
- **`error.message` o `err.message` expuesto al usuario**:
  - Action outer catch: `err.message` — seguro porque todos los throws internos usan mensajes controlados.
  - Botón catch: mensaje fijo, sin `err.message`. ✅

---

## 6. Riesgos pendientes (documentados, no bloqueantes)

### Delete + insert no atómico
- **Riesgo**: Si `delete` pasa pero `insert` falla (timeout, error de BD), el plan queda sin semanas hasta la próxima regeneración.
- **Mitigación actual**: El `throw` dentro del execute provoca refund de créditos; el `status` del plan NO se actualiza (permanece en su estado anterior). El docente verá el error y puede reintentar.
- **Futura mejora**: Cuando se aplique la migración remota, mover a RPC transaccional en Postgres (`BEGIN/COMMIT`). No se implementa en este prompt para no aumentar alcance.
- **Ownership**: `delete` y `insert` incluyen `user_id` → nunca toca semanas de otro usuario. ✅

### Estados aprobados sin UI de gestión
- **Riesgo**: Una vez que PROMPT 14.6 permita aprobar semanas, si un docente aprobó semanas y regenera el análisis desde la UI de PROMPT 14.5, el pre-flight guard ahora bloquea la operación con mensaje claro. El docente no puede perder semanas aprobadas accidentalmente.

---

## 7. Validaciones

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes en otros módulos |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK — rutas `/app/planificacion-mensual` y `/app/planificacion-mensual/[id]` presentes |

---

## 8. Próximo paso recomendado

**PROMPT 14.6** — Aprobar semanas: botón "Aprobar semana", edición inline de campos propuestos (`proposed_objectives`, `proposed_content`, `proposed_activities`), indicador visual de estado por semana.
