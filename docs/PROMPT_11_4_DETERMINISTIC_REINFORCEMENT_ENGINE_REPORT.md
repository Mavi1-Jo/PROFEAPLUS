# PROFEA A+ — PROMPT 11.4 Motor determinístico de bajo logro

**Fecha:** 2026-05-09

---

## 1. Objetivo

Implementar un motor determinístico sin IA que detecte señales pedagógicas de bajo logro desde `gradebook_entries` y cree sugerencias de apoyo en `reinforcement_suggestions`, con `source_type = "deterministic"`, idempotencia por fingerprint y lenguaje pedagógico seguro.

---

## 2. Auditoría previa

| Elemento | Resultado |
|---|---|
| Tabla `reinforcement_suggestions` | ✅ Existe. `source_type` CHECK incluye `'deterministic'`. `evidence_json jsonb`, `metadata jsonb`. |
| `source_type = "deterministic"` | ✅ Ya permitido en CHECK constraint |
| Campos para idempotencia | ✅ `metadata jsonb` para fingerprint |
| `gradebook_entries.grade_numeric` | ✅ Existe, `numeric(4,2)` nullable |
| `evaluations.oa_codes` | ✅ Existe, `jsonb`, usado para `learning_objective` |
| `evaluation_students.grading_status` | ✅ Existe, `needs_teacher_approval\|graded` etc. |
| Acción de aprobación IA | `approveAiGradingToGradebook` en `grading.ts` (PROMPT 11.3) |
| Dónde conectar motor automático | Al final de `approveAiGradingToGradebook` si `grade < 4.0` |
| Botón manual | `/app/reforzamiento` (sección "Mis sugerencias") |
| Riesgo de duplicados | Bajo — fingerprint en metadata + check in-memory antes de insertar |

---

## 3. Criterios determinísticos

| Criterio | Umbral | Estado |
|---|---|---|
| Bajo logro individual | `grade_numeric < 4.0` por alumno/evaluación | ✅ Implementado |
| Bajo logro grupal | `avg < 4.0` OR `≥40% del curso bajo 4.0` (mínimo 3 notas) | ✅ Implementado |
| Pendientes sin entrega/corrección | Diferido — ya cubierto por `runAlertEngineForEvaluation` y `teacher_tasks` | Documentado como futuro |

---

## 4. Idempotencia

| Regla | Implementación | Estado |
|---|---|---|
| Fingerprint individual | `low_grade_individual:${evaluationId}:${studentId}` | ✅ |
| Fingerprint grupal | `low_grade_group:${evaluationId}` | ✅ |
| No duplica sugerencias activas | Fetch previo de sugerencias `deterministic` + check in-memory | ✅ |
| Actualiza/omite si existe | Omite (skipped++) sin modificar la sugerencia existente | ✅ |

---

## 5. Cambios server-side

| Archivo | Cambio | Estado |
|---|---|---|
| `src/app/actions/reinforcement-engine.ts` (nuevo) | Motor determinístico completo: Criteria A + B, idempotencia, `evidence_json`, revalidación de rutas | ✅ |
| `src/app/actions/grading.ts` | Import `runDeterministicReinforcementEngine` + llamada no-bloqueante si `grade < 4.0` al aprobar nota IA | ✅ |

---

## 6. Conexión con aprobación de notas

| Flujo | Estado |
|---|---|
| `approveAiGradingToGradebook` dispara motor si `grade < 4.0` | ✅ |
| No bloquea registro de nota si falla el motor | ✅ (`try/catch` con `console.error`) |
| Solo genera sugerencia si hay bajo logro | ✅ Condición `gradeNumeric < 4.0` antes de llamar motor |

---

## 7. Cambios UI

| Archivo | Cambio | Estado |
|---|---|---|
| `src/components/reinforcement/run-reinforcement-engine-button.tsx` (nuevo) | Botón "Detectar apoyos sugeridos" con auth, toast de resultado y `router.refresh()` | ✅ |
| `src/app/app/reforzamiento/page.tsx` | Botón incluido junto al título de "Mis sugerencias" (solo para usuarios autenticados) | ✅ |
| `src/components/reinforcement/reinforcement-list.tsx` | Badge "Regla automática" (azul, con ícono Radar) para `source_type === "deterministic"`, sección de evidencia en panel expandible | ✅ |

---

## 8. Evidencia mostrada al docente

| Elemento | Estado |
|---|---|
| Badge "Regla automática" | ✅ Azul, diferenciado de "IA" (púrpura) y "Manual" (gris) |
| Nota registrada (individual) | ✅ Muestra `grade_numeric` desde `evidence_json` |
| Promedio grupal (grupal) | ✅ Muestra `average_grade` y `below_threshold_pct` |
| Título de la evaluación | ✅ Muestra `evaluation_title` |
| Regla aplicada | ✅ Muestra `rule` humanizado (sin guiones bajos) |
| Lenguaje sin diagnóstico | ✅ Solo "bajo logro", "objetivo trabajado", "actividad de refuerzo" |

---

## 9. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 10. Seguridad

| Check | Resultado |
|-------|-----------|
| `.env.local` trackeado | ❌ No ✅ |
| `supabase/.temp` trackeado | ❌ No ✅ |
| Secrets hardcodeados | ❌ Ninguno ✅ |
| Service role usado | ❌ Solo cliente RLS ✅ |
| IA usada por motor determinístico | ❌ No — solo SQL + lógica TypeScript ✅ |
| Migraciones nuevas | ❌ No requeridas (`source_type = 'deterministic'` ya estaba en CHECK) ✅ |
| Push | ❌ No realizado ✅ |

---

## 11. Commit

Ver hash en `git log --oneline`.

---

## 12. Próximo paso recomendado

**PROMPT 11.5** — Corregir encoding roto en prompts IA y textos técnicos.
