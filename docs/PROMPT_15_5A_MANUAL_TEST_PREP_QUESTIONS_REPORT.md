# PROMPT 15.5A — Preguntas manuales base Preparación de pruebas

**Fecha:** 2026-05-24
**Rama:** `main`
**Commit base:** `f3be4d5` (PROMPT 15.5 — IA preguntas finales)
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Desbloquear PROMPT 15.6 (exportación DOCX) creando preguntas base editables
desde `blueprint_json` sin usar Gemini, sin créditos IA, sin Storage.

El documento de prueba tiene `status = blueprint_ready` y `questions_count = 0`
porque la cuota de Gemini en STAGING no permitía ejecutar PROMPT 15.5.

---

## 2. Compuerta STAGING

| Campo | Valor |
|---|---|
| Documento | `d2566e31-886d-46db-82ac-9c149ed868da` |
| `status` | `blueprint_ready` ✅ |
| `questions_count` | `0` ✅ |
| `has_blueprint` | `true` ✅ |
| `sections_count` | `4` ✅ |

---

## 3. Action implementada

### `createManualTestPrepQuestions`

| Propiedad | Valor |
|---|---|
| Archivo | `src/app/actions/test-prep.ts` |
| Tipo | Server Action (`"use server"`) |
| Créditos | ❌ No — sin `runWithAiCredits` |
| Gemini | ❌ No |
| Auth | `supabase.auth.getUser()` |
| Result | `ActionResult<{ documentId; questionsCount }>` |

**Flujo:**
1. `getUser()` → falla si no autenticado
2. Carga doc + blueprint de STAGING (RLS owner-only)
3. Valida blueprint con `validateTestPrepBlueprint()`
4. Si `questions_count > 0` y `replaceExisting = false` → retorna `QUESTIONS_ALREADY_EXIST`
5. `buildManualTestPrepQuestionsFromBlueprint()` → 8–12 preguntas base
6. Si `replaceExisting = true` → delete preguntas existentes
7. Insert en `test_prep_questions` en lote
8. Update `status = generated`, `total_questions`, `total_points`
9. `revalidatePath("/app/preparacion-pruebas")`

### Helpers internos añadidos

| Helper | Función |
|---|---|
| `buildManualOptions(type)` | Genera opciones A/B/C/D o V/F según tipo |
| `buildManualCorrectAnswer(type)` | Respuesta correcta placeholder según tipo |
| `buildManualQuestionText(type, topic, index)` | Texto de pregunta base por tipo y tema |
| `buildManualExplanation(type, section)` | Explicación pedagógica base por tipo |
| `buildManualCalculationSteps(type, section, subject)` | Pasos de cálculo (solo si math + calc) |
| `buildManualTestPrepQuestionsFromBlueprint(args)` | 8–12 filas, max 3/sección, rotación para `mixed` |

---

## 4. Tipos de pregunta soportados

Rotación para `mixed`: `[alternatives, true_false, short_answer, reading_comprehension]`

| Tipo | options | correct_answer | calculation_steps |
|---|---|---|---|
| `alternatives` | A/B/C/D | "A" | null |
| `true_false` | V/F | "Verdadero" | null |
| `short_answer` | null | placeholder | null |
| `open_response` | null | placeholder | null |
| `essay` | null | placeholder | null |
| `reading_comprehension` | null | placeholder | null |
| `matching` | null | instrucción | null |
| `fill_blank` | null | placeholder | null |
| `calculation` | null | "Ver pasos…" | template 4 pasos (si math) |
| `problem_solving` | null | "Ver desarrollo…" | template 4 pasos (si math) |
| `mixed` | rotación | según tipo efectivo | según tipo efectivo |

---

## 5. UI implementada

| Componente | Archivo |
|---|---|
| `TestPrepManualQuestionsButton` | `src/components/test-prep/test-prep-manual-questions-button.tsx` |

- `useTransition` + `useRouter().refresh()`
- Modal de confirmación inline (sin dialog externo)
- Texto: "Crear preguntas manuales de prueba · No consume créditos"
- Sin `AiCreditEstimateBox`, sin selector de modo, sin créditos

### Panel actualizado

`src/components/test-prep/test-prep-questions-panel.tsx`:
- Importa `TestPrepManualQuestionsButton`
- En estado "sin preguntas" y `canGenerate = true`: muestra ambos botones en `space-y-3`

---

## 6. Seguridad

| Check | Resultado |
|---|---|
| Usa `service_role` | ❌ No ✅ |
| Usa `getSession()` | ❌ No ✅ |
| Usa Gemini/GEMINI_API_KEY | ❌ No ✅ |
| Usa `runWithAiCredits` | ❌ No ✅ |
| Storage / exports / share links | ❌ No ✅ |
| Producción tocada | ❌ No ✅ |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ build exitoso |

---

## 8. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-leomz7c8v-mavi-innovaitions-projects.vercel.app` |
| Target | `null` ✅ |
| Producción tocada | ❌ NO ✅ |

---

## 9. QA — pendiente verificación manual

URL de prueba:
`https://profeaplus-leomz7c8v-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`

### SQL de verificación post-QA

```sql
select id, status, total_questions, total_points
from public.test_prep_documents
where id = 'd2566e31-886d-46db-82ac-9c149ed868da';

select count(*) as questions_count
from public.test_prep_questions
where document_id = 'd2566e31-886d-46db-82ac-9c149ed868da';

select question_number, question_type, points,
       length(question_text) as q_len,
       length(correct_answer) as a_len,
       length(explanation) as e_len
from public.test_prep_questions
where document_id = 'd2566e31-886d-46db-82ac-9c149ed868da'
order by order_index
limit 20;
```

### Criterios de éxito

- `status = generated`
- `questions_count >= 8`
- `q_len > 0`, `a_len > 0`, `e_len > 0` en todas las filas

---

## 10. Qué NO se implementó

| Funcionalidad | Estado |
|---|---|
| Export DOCX/PDF | ❌ — PROMPT 15.6 |
| Supabase Storage | ❌ No implementado |
| `test_prep_exports` | ❌ No implementado |
| Share links / ruta pública | ❌ No implementado |
| Banco de preguntas | ❌ No implementado |
| Ajuste con IA | ❌ No implementado |

---

## 11. Próximo paso

**PROMPT 15.6** — Exportación DOCX del material (ahora desbloqueada con `status = generated`).
