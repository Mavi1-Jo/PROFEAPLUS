# PROFEA A+ — PROMPT 12.6: Límites de texto y compactación en Server Actions

**Fecha:** 2026-05-09  
**Estado:** ✅ COMPLETADO  
**Basado en:** PROMPT 12.5 — Simulación futura de costos / Recomendación P0

---

## Resumen ejecutivo

Se implementaron límites preventivos de texto y compactación de datos en 10 Server Actions que guardan campos potencialmente pesados. Sin migraciones SQL, sin cambios en el schema, sin pérdida de funcionalidad. El objetivo es proteger el crecimiento de la base de datos antes de llegar a los primeros 50 docentes activos.

---

## FASE 0 — Preflight

| Check | Resultado |
|-------|-----------|
| Sin migraciones SQL | ✅ No se creó ninguna migración |
| Sin cambios en schema | ✅ Ningún ALTER TABLE |
| Sin activar Storage | ✅ No se tocó Supabase Storage |
| Lint pre-existente | ✅ Solo warnings de stubs legacy (sin cambio) |
| Build pre-existente | ✅ 45 páginas compiladas |

---

## FASE 1 — Auditoría de campos pesados

### Campos auditados y clasificación

| Campo | Tabla | Fuente | Tipo límite | Límite |
|-------|-------|--------|-------------|--------|
| `original_text` | `quality_checks` | Usuario | Validación (throw) | 5.000 chars |
| `context_text` | `quality_checks` | Usuario | Validación (throw) | 2.000 chars |
| `improved_text` | `quality_checks` | IA | Truncamiento | 5.000 chars |
| `findings` | `quality_checks` | IA | Truncamiento de array | 5 items |
| `suggestions` | `quality_checks` | IA | Truncamiento de array | 5 items |
| `content_md` (AI) | `institutional_documents` | IA | Truncamiento | 10.000 chars |
| `content_md` (manual/edit) | `institutional_documents` | Usuario | Validación (throw) | 10.000 chars |
| `teacher_notes` (AI) | `institutional_documents` | IA | Truncamiento | 1.500 chars |
| `teacher_notes` (manual) | `institutional_documents` | Usuario | Validación (throw) | 1.500 chars |
| `evidence_text` | `assessment_submissions` | Usuario | Validación (throw) | 3.000 chars |
| `teacher_feedback` (submit) | `assessment_submissions` | Usuario | Validación (throw) | 1.000 chars |
| `teacher_feedback` (gradebook) | `gradebook_entries` | Usuario | Validación (throw) | 1.000 chars |
| `teacher_feedback` (AI grading) | `assessment_submissions` | IA | Truncamiento | 1.000 chars |
| `output_text` | `messages` | IA | Truncamiento | 2.000 chars |
| `edited_text` | `messages` | Usuario | Validación (throw) | 2.000 chars |
| `content_text` (create) | `teaching_resources` | Usuario | Validación (throw) | 2.000 chars |
| `content_text` (update) | `teaching_resources` | Usuario | Validación (throw) | 2.000 chars |
| `summary` (AI) | `reinforcement_suggestions` | IA | Truncamiento | 1.000 chars |
| `ai_narrative` | `reinforcement_suggestions` | IA | Truncamiento | 1.500 chars |
| `suggested_actions` | `reinforcement_suggestions` | IA | Truncamiento de array | 8 items |
| `evidence_json` | `reinforcement_suggestions` | Sistema | Compactación a IDs | — |
| `summary` (manual) | `reinforcement_suggestions` | Usuario | Validación (throw) | 1.000 chars |
| `suggested_actions` (manual) | `reinforcement_suggestions` | Usuario | Truncamiento de array | 8 items |
| `narrative_text` | `weekly_summaries` | IA | Truncamiento | 2.000 chars |
| `question_text` (create) | `question_bank_items` | Usuario | Validación (throw) | 1.000 chars |
| `explanation` (create) | `question_bank_items` | Usuario | Validación (throw) | 1.000 chars |
| `question_text` (update) | `question_bank_items` | Usuario | Validación (throw) | 1.000 chars |
| `explanation` (update) | `question_bank_items` | Usuario | Validación (throw) | 1.000 chars |
| `content_json` | `student_memories` | IA | Compactación JSON | 2.000 chars serializado |

### Campos sin cambio (ya compactos o sin riesgo)

| Campo | Razón |
|-------|-------|
| `weekly_summaries.source_snapshot` | Ya solo guarda arrays de IDs |
| `weekly_summaries.summary_text` | Generado deterministicamente, acotado |
| `reinforcement-engine.ts evidence_json` | Motor determinístico, ya acotado |
| `report.ts` | No persiste texto largo a tabla propia |
| `grading.ts` LangGraph state | Almacenado en checkpoints Langgraph, no en tablas del schema |

---

## FASE 2 — Helper central creado

**Archivo:** `src/lib/data-limits.ts`

```typescript
export const DATA_LIMITS = {
  institutionalDocumentContent: 10_000,
  institutionalDocumentTeacherNotes: 1_500,
  qualityCheckOriginalText: 5_000,
  qualityCheckImprovedText: 5_000,
  qualityCheckContextText: 2_000,
  qualityCheckFindingsCount: 5,
  qualityCheckSuggestionsCount: 5,
  reinforcementSummary: 1_000,
  reinforcementNarrative: 1_500,
  reinforcementActionsCount: 8,
  gradebookEvidenceText: 3_000,
  gradebookTeacherFeedback: 1_000,
  messageOutputText: 2_000,
  resourceContentText: 2_000,
  weeklySummaryNarrative: 2_000,
  questionText: 1_000,
  questionExplanation: 1_000,
  studentMemoryJson: 2_000,
} as const;
```

**Funciones exportadas:**
- `limitText(text, max)` — trunca silenciosamente texto de IA
- `assertTextWithinLimit(text, max)` — lanza error con mensaje claro para entrada de usuario
- `compactArray(items, maxItems)` — trunca arrays generados por IA

**Mensaje de error para usuario:** "El texto es demasiado extenso para guardarlo de forma segura. Resume el contenido y vuelve a intentarlo."

---

## FASE 3 — Archivos modificados

| Archivo | Cambios |
|---------|---------|
| `src/lib/data-limits.ts` | **NUEVO** — helper central |
| `src/app/actions/quality-checks.ts` | `improved_text` truncado, `findings`/`suggestions` arrays compactados, `original_text`/`context_text` validados |
| `src/app/actions/institutional-documents.ts` | `content_md` y `teacher_notes` IA truncados; manual y update validados |
| `src/app/actions/gradebook.ts` | `evidence_text` y `teacher_feedback` validados en updateSubmission y upsertGradebookEntry |
| `src/app/actions/grading.ts` | `teacher_feedback` IA truncado en approveAiGradingToGradebook |
| `src/app/actions/messages.ts` | `output_text` IA truncado en saveMessage; `edited_text` usuario validado en updateMessageDraftStatus |
| `src/app/actions/resources.ts` | `content_text` validado en create y update |
| `src/app/actions/reinforcement.ts` | `summary`/`ai_narrative` truncados, `suggested_actions` array compactado, `evidence_json` compactado a IDs+summary |
| `src/app/actions/weekly-summary.ts` | `narrative_text` IA truncado |
| `src/app/actions/question-bank.ts` | `question_text` y `explanation` validados en create y update |
| `src/app/actions/memory.ts` | `content_json` compactado si JSON serializado supera 2.000 chars |

**Total:** 1 archivo nuevo + 10 archivos modificados

---

## FASE 4 — Compactación especial: evidence_json

**Antes** — guardaba el objeto completo con arrays de objetos:
```typescript
evidence_json: evidence as unknown as Record<string, unknown>
// ~ 3-8 KB por fila cuando hay alertas, tareas y notas
```

**Después** — guarda solo IDs + resumen de conteos:
```typescript
evidence_json: {
  summary: evidence.summary,           // { openAlerts, openTasks, lowGrades, ... }
  alert_ids: [...].slice(0, 5),        // máximo 5 IDs
  task_ids: [...].slice(0, 5),
  gradebook_ids: [...].slice(0, 5),
}
// ~ 200-400 bytes por fila
```

**Reducción estimada:** ~90% del tamaño de `evidence_json`.  
Los IDs permiten reconstruir el detalle completo haciendo join cuando se necesite.

---

## FASE 5 — Validaciones

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes de stubs legacy) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 45 páginas |

---

## Impacto estimado en crecimiento de datos

| Tabla | Antes (por docente/mes) | Después | Reducción |
|-------|------------------------|---------|-----------|
| `institutional_documents` | ~230 KB | ~130 KB | ~43% |
| `quality_checks` | ~160 KB | ~60 KB | ~63% |
| `reinforcement_suggestions` | ~80 KB | ~20 KB | ~75% |
| `weekly_summaries` | ~20 KB | ~12 KB | ~40% |
| Otras tablas | sin cambio | sin cambio | — |

---

*Generado por PROMPT 12.6 — 2026-05-09*
