# PROMPT 14.5 — Análisis IA: propuesta de mapa mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Implementar la primera integración IA de Planificación mensual: analizar el documento base guardado y proponer un mapa de semanas (`monthly_plan_weeks`) con objetivos, contenidos y actividades para cada semana del mes. Conectar con el sistema de Créditos IA.

---

## 2. Archivos creados/modificados

| Archivo | Propósito |
|---|---|
| `src/app/actions/monthly-planning.ts` | **MODIFICADO** — Agrega imports IA (`GoogleGenAI`, `Type`, `runWithAiCredits`, `limitTextWithInfo`, `limitText`), instancia `ai`, y función `analyzeMonthlyPlanDocument` |
| `src/components/monthly-planning/monthly-plan-analyze-button.tsx` | **CREADO** — Componente cliente con full AI credits UI (mode selector, estimate box, confirmation preference, confirmation dialog) |
| `src/components/monthly-planning/monthly-plan-weeks-map.tsx` — | **CREADO** — Lista de semanas propuestas con campos objetivos/contenidos/actividades y estado badge |
| `src/app/app/planificacion-mensual/[id]/page.tsx` | **MODIFICADO** — Agrega `getMonthlyPlanWeeks` al fetch paralelo, sección "Mapa mensual sugerido", `MonthlyPlanAnalyzeButton`, `MonthlyPlanWeeksMap` |

---

## 3. Server action `analyzeMonthlyPlanDocument`

### Firma
```typescript
export async function analyzeMonthlyPlanDocument(
  planId: string,
  options?: {
    documentId?: string;
    creditMode?: MonthlyPlanCreditMode;
  }
): Promise<ActionResult<{ weeksCreated: number }>>
```

### Flujo
1. Autenticación y validación de `creditMode`
2. Fetch de plan con ownership check (`user_id` filter)
3. Fetch del documento más reciente (o el especificado por `documentId`)
4. Validación: `content_text` no vacío
5. Truncación del documento a 6.000 chars para el prompt
6. Llamada IA via `runWithAiCredits` con operación `monthly_planning_analyze_document`
7. Dentro de `execute`:
   - `ai.models.generateContent` con `responseMimeType: "application/json"` y `responseSchema`
   - Parse JSON → normalización de `week_number` (1-5) y truncación de campos (`limitTextWithInfo`)
   - Delete existente + insert nuevas filas en `monthly_plan_weeks`
   - Update plan `status → "map_proposed"`
8. `revalidatePath` en `/app/planificacion-mensual` y `/app/planificacion-mensual/[planId]`
9. Captura de errores con `try/catch` → `ActionResult { ok: false, error }`

### Créditos IA
- Operación: `monthly_planning_analyze_document`
- Modos: Ahorro (prompt breve) / Estándar / Completo (detallado)
- `runWithAiCredits` gestiona reserve→execute→commit/refund; errores INSUFFICIENT_CREDITS llegan con mensaje user-friendly

---

## 4. Componente `MonthlyPlanAnalyzeButton`

### Comportamiento sin documentos
- Muestra bloque disabled con mensaje "Agrega primero un documento base"
- Sin botón, sin opciones IA

### Comportamiento con documentos
- `AiCreditModeSelector` (Ahorro/Estándar/Completo)
- `AiCreditEstimateBox` con `operationType="monthly_planning_analyze_document"`
- `AiCreditConfirmationPreference` (toggle "Confirmar antes de generar")
- Botón "Proponer mapa de semanas" con spinner "Analizando..."
- Si `confirmBeforeGenerate=true`: muestra `AiCreditConfirmationDialog` antes de ejecutar
- On success: `toast.success` con cantidad de semanas + `router.refresh()`
- On error: `toast.error` con `result.error` o `err.message`

---

## 5. Componente `MonthlyPlanWeeksMap`

### Estado vacío
- Ícono `CalendarDays`, texto orientador
- Solo se muestra cuando hay documentos pero no semanas aún

### Cards de semanas
- "Semana N" + badge de estado con colores semánticos
- `week_label` como título descriptivo
- Secciones: Objetivos propuestos, Contenidos propuestos, Actividades propuestas
- Íconos: `BookOpen`, `Layers`, `Play`
- Nota footer: "Revisa estas semanas antes de generar materiales."

---

## 6. Seguridad

- `analyzeMonthlyPlanDocument` filtra por `user_id` en plan y documento → no puede analizar recursos ajenos
- `delete` y `insert` en `monthly_plan_weeks` incluyen `user_id` → doble filtro
- No se loguea el contenido del documento (`console.error` solo registra el error)
- Mensajes de error al usuario son genéricos; detalles internos solo en `console.error`
- Sin service role, sin `getSession()`

---

## 7. Qué NO se implementó todavía

- **Aprobar/editar semanas individualmente**: acciones server ya existen (`approveMonthlyPlanWeek`, `updateMonthlyPlanWeek`), UI en PROMPT 14.6+
- **Re-análisis con documento específico**: `documentId` option existe en la action, pero la UI siempre usa el más reciente
- **Generación de materiales por semana**: PROMPT 14.6+
- **Upload PDF/DOCX**: solo texto pegado en MVP

---

## 8. Próximo paso recomendado

**PROMPT 14.6** — Aprobar semanas y gestionar estado individual: botón "Aprobar semana", edición inline de campos propuestos, navegación al detalle de semana para generar materiales.
