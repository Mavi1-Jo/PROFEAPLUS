# PROFEA A+ — PROMPT 12.6Q-B: Aviso de truncamiento en UI de corrección IA

**Fecha:** 2026-05-09  
**Estado:** ✅ COMPLETADO  
**Basado en:** PROMPT 12.6Q (commit anterior)

---

## 1. Objetivo

Cerrar la brecha visual restante: agregar avisos de truncamiento de texto IA en los dos componentes de corrección (grading) que no los tenían aún — `assessment-wizard.tsx` y `gradebook-panel.tsx`. Sin cambios en DB, sin migraciones.

---

## 2. Brecha identificada en PROMPT 12.6Q

| Módulo | Aviso implementado en 12.6Q |
|--------|---------------------------|
| Revisor pedagógico | ✅ |
| Documentos escolares | ✅ |
| Mensajes a apoderados | ✅ |
| Apoyo a estudiantes | ✅ |
| Resumen semanal | ✅ |
| **Corrección IA (wizard)** | ❌ — faltaba |
| **Libro de notas (tabla)** | ❌ — faltaba |

---

## 3. Archivos modificados

### `src/components/grading/assessment-wizard.tsx`

**Imports agregados:**
```typescript
import { AI_TRUNCATION_MARKER, DATA_LIMITS } from "@/lib/data-limits";
import { ContentLimitNotice } from "@/components/shared/content-limit-notice";
```

**Caso A — Step 3 (HITL Review): `draftSuggestion.feedback_for_student`**

El feedback llega directo desde el estado LangGraph — puede exceder el límite antes de ser guardado. El aviso se muestra cuando el texto ya supera `DATA_LIMITS.gradebookTeacherFeedback` (1.000 chars) o contiene el marcador de truncamiento.

```tsx
{(draftSuggestion.feedback_for_student.length > DATA_LIMITS.gradebookTeacherFeedback ||
  draftSuggestion.feedback_for_student.includes(AI_TRUNCATION_MARKER)) && (
  <ContentLimitNotice className="mb-2" />
)}
```

**Caso B — Step 4 (Resultado final): `suggestion.feedback_for_student`**

Mismo criterio que el step 3 — misma implementación sobre `suggestion`.

---

### `src/components/evaluations/gradebook-panel.tsx`

**Import agregado:**
```typescript
import { AI_TRUNCATION_MARKER, hasStorageLimitNotice } from "@/lib/data-limits";
```

**Interfaces extendidas:**
```typescript
interface Submission {
  // ... campos existentes ...
  metadata?: Record<string, unknown> | null;  // NUEVO
}

interface GradebookEntry {
  // ... campos existentes ...
  metadata?: Record<string, unknown> | null;  // NUEVO
}
```

**Indicador compacto bajo el Textarea de teacher_feedback:**

La tabla compacta (Textarea de `h-7 w-40`) no admite el componente `ContentLimitNotice` completo sin romper el layout. Se usa un indicador de texto mínimo:

```tsx
{(row.submission?.teacher_feedback?.includes(AI_TRUNCATION_MARKER) ||
  hasStorageLimitNotice(row.submission?.metadata) ||
  hasStorageLimitNotice(row.gradebookEntry?.metadata)) && (
  <span className="text-xs text-amber-600">⚠ Acortado por IA</span>
)}
```

Detecta el marcador en el texto guardado O la flag `storageLimits.applied` en metadata de submission o gradebook entry.

---

## 4. Lógica de detección por componente

| Componente | Fuente del texto | Mecanismo de detección |
|------------|-----------------|----------------------|
| `assessment-wizard` step 3 | LangGraph state (pre-DB) | `length > DATA_LIMITS` OR `includes(AI_TRUNCATION_MARKER)` |
| `assessment-wizard` step 4 | LangGraph state (pre-DB) | `length > DATA_LIMITS` OR `includes(AI_TRUNCATION_MARKER)` |
| `gradebook-panel` tabla | DB (`teacher_feedback` guardado) | `includes(AI_TRUNCATION_MARKER)` OR `hasStorageLimitNotice(metadata)` |

---

## 5. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes de stubs legacy) |
| `npm run build` | ✅ 45 páginas |

---

## 6. Seguridad

| Check | Estado |
|-------|--------|
| Secretos en diff | Ninguno |
| Migraciones nuevas | NINGUNA |
| DB modificada | NO |
| Texto original guardado en metadata | NO |

---

## 7. Cobertura final de avisos de truncamiento IA

| Módulo | Componente | Aviso visible | Mecanismo |
|--------|-----------|--------------|-----------|
| Revisor pedagógico | `quality-check-list.tsx` | ✅ `ContentLimitNotice` | `hasStorageLimitNotice(metadata)` |
| Documentos escolares | `institutional-document-list.tsx` | ✅ `ContentLimitNotice` | `hasStorageLimitNotice(metadata)` |
| Mensajes a apoderados | `comunicaciones/page.tsx` | ✅ `ContentLimitNotice` | `includes(AI_TRUNCATION_MARKER)` |
| Apoyo a estudiantes | `reinforcement-list.tsx` | ✅ `ContentLimitNotice` | `hasStorageLimitNotice(metadata)` |
| Resumen semanal | `weekly-summary-card.tsx` | ✅ `ContentLimitNotice` | `includes(AI_TRUNCATION_MARKER)` |
| Corrección IA wizard | `assessment-wizard.tsx` | ✅ `ContentLimitNotice` | `length > limit` OR `includes(marker)` |
| Libro de notas tabla | `gradebook-panel.tsx` | ✅ indicador compacto | `includes(marker)` OR `hasStorageLimitNotice` |

**Cobertura: 7/7 módulos con texto IA visible.**

---

*Generado por PROMPT 12.6Q-B — 2026-05-09*
