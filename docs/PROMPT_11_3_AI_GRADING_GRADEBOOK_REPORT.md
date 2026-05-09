# PROFEA A+ — PROMPT 11.3 Corrección IA conectada a gradebook

**Fecha:** 2026-05-09

---

## 1. Objetivo

Asegurar que la corrección IA del wizard en `/app/evaluar` pueda conectarse explícitamente al libro de notas formal (`gradebook_entries`), solo cuando el docente lo aprueba de forma explícita.

---

## 2. Auditoría previa

| Elemento | Resultado |
|---|---|
| Tabla `gradebook_entries` | ✅ Existe. `status` CHECK: `draft\|pending_review\|published\|exempted\|absent`. `source` CHECK: `manual\|submission\|imported`. `metadata jsonb` disponible para trazabilidad IA. UNIQUE en `(evaluation_id, student_id)` y `(evaluation_student_id)`. |
| Tabla `assessment_submissions` | ✅ Existe. `grade_numeric`, `grade_text`, `teacher_feedback`. UNIQUE en `(evaluation_id, student_id)`. |
| Tabla `evaluation_students` | ✅ Existe. `grading_status` CHECK: `not_started\|in_review\|needs_teacher_approval\|graded`. UNIQUE en `(evaluation_id, student_id)`. |
| Acción de corrección IA actual | `runGradingAgent` en `grading.ts` — no registra nada en gradebook |
| Acción `saveAssessment` | Guarda en tabla `assessments` solamente — desconectada de gradebook |
| Botón de aprobación actual | HITL ya aprueba el borrador IA → Step 4, pero "Guardar Evaluación" no conecta a gradebook |
| `upsertGradebookEntry` | ✅ Ya existe en `gradebook.ts` con validación completa |
| `approveAiGradingToGradebook` | ❌ No existía — creada en este PROMPT |
| Riesgo de duplicidad | Bajo — UNIQUE constraints + upsert por `evaluation_student_id` |

---

## 3. Regla de aprobación docente

| Regla | Implementación |
|---|---|
| No registra al generar IA | ✅ `runGradingAgent` es read-only respecto a gradebook |
| Requiere aprobación docente | ✅ Botón "Aprobar y registrar nota" explícito en Step 4 |
| Auth obligatorio | ✅ `supabase.auth.getUser()` → error si no autenticado |
| Owner check `user_id` | ✅ `.eq("user_id", user.id)` en cada query |
| Validación evaluación | ✅ Fetch de `evaluations` con `user_id` — 404 si no pertenece |
| Validación roster | ✅ Fetch de `evaluation_students` — error si alumno no está en roster |
| Validación nota | ✅ Rango 1.0–7.0 si `gradeNumeric` está presente |
| Evita duplicados | ✅ Upsert por `evaluation_student_id` (UNIQUE index) |

---

## 4. Cambios server-side

| Archivo | Cambio | Estado |
|---|---|---|
| `src/app/actions/grading.ts` | Añade `import { revalidatePath }` + nueva acción `approveAiGradingToGradebook` | ✅ |
| `src/app/app/evaluar/page.tsx` | Importa `getEvaluations`, lo fetcha y lo pasa al wizard | ✅ |

### `approveAiGradingToGradebook` — flujo interno

1. Auth → error 401-style si no autenticado
2. Valida `evaluationId` y `studentId` presentes
3. Valida nota en rango chileno (1.0–7.0) si presente
4. Fetch `evaluations` `.eq("user_id", user.id)` → error si no existe/no es del docente
5. Fetch `evaluation_students` `.eq("evaluation_id").eq("student_id").eq("user_id")` → error si alumno no está en roster
6. Upsert `assessment_submissions`: update si existe, insert si no
7. Upsert `gradebook_entries`: update si existe, insert si no. `source='submission'`, `status='published'`, `metadata` con trazabilidad IA
8. Update `evaluation_students.grading_status = 'graded'`
9. Revalida `/app/evaluar`, `/app/evaluaciones`, `/app/evaluaciones/[id]`, `/app/evaluaciones/resultados`

---

## 5. Cambios UI

| Archivo | Cambio | Estado |
|---|---|---|
| `src/components/grading/assessment-wizard.tsx` | Añade prop `evaluations: Evaluation[]`, estados `targetEvaluationId / registering / registered`, handler `handleRegisterInGradebook`, sección "Registrar en libro de notas" en Step 4 | ✅ |

### Comportamiento UI en Step 4

- Si `studentId` está vacío: sección oculta (grading sin alumno específico no conecta a gradebook)
- Si `studentId` está presente y no hay evaluaciones para el curso: aviso + link a `/app/evaluaciones`
- Si hay evaluaciones: selector filtrado por `courseId` + botón "Aprobar y registrar nota"
- Tras registrar exitosamente: badge verde "Nota registrada en el libro de notas."
- "Nueva Evaluación" resetea todos los estados incluyendo `targetEvaluationId` y `registered`

---

## 6. Integración con gradebook_entries

| Acción | Estado |
|---|---|
| Insert si no existe | ✅ |
| Update si existe | ✅ (upsert por `evaluation_student_id`) |
| Feedback guardado | ✅ (`teacher_feedback = suggestion.feedback_for_student`) |
| Metadata / trazabilidad IA | ✅ `{ source: "ai_grading", approved_by_teacher: true, approved_at: now, ai_suggestion: ... }` |
| Revalidación resultados | ✅ `revalidatePath("/app/evaluaciones/resultados")` |

---

## 7. Submissions / roster

| Tabla | Cambio | Estado |
|---|---|---|
| `assessment_submissions` | Update con nota + feedback si existe; insert si no existe | ✅ |
| `evaluation_students` | `grading_status` → `"graded"` tras aprobación | ✅ |

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 9. Seguridad

| Check | Resultado |
|-------|-----------|
| `.env.local` trackeado | ❌ No ✅ |
| `supabase/.temp` trackeado | ❌ No ✅ |
| Secrets hardcodeados | ❌ Ninguno ✅ |
| Service role usado | ❌ Solo cliente RLS ✅ |
| Migraciones nuevas | ❌ No requeridas ✅ (UNIQUE constraints ya existían) |
| Push | ❌ No realizado ✅ |

---

## 10. Commit

Ver hash en `git log --oneline`.

---

## 11. Próximo paso recomendado

**PROMPT 11.4** — Motor determinístico de bajo logro → sugerencias automáticas de apoyo.
