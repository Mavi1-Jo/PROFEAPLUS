# PROMPT 15.4 — IA blueprint Preparación de pruebas

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Commit:** ver FASE 8  
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Implementar la primera acción IA del módulo Preparación de pruebas: `test_prep_suggest_blueprint`.

Genera un blueprint (estructura editable) del material usando Gemini 2.5 Flash. Guarda en `blueprint_json` y cambia estado a `blueprint_ready`. No genera preguntas finales.

---

## 2. Auditoría previa

| Área | Hallazgo | Decisión |
|---|---|---|
| `runWithAiCredits` | Patrón en `monthly-planning.ts` — `execute()` lanza errores para triggear refund | Reutilizar patrón exacto |
| `AiCreditEstimateBox` | Recibe `operationType` + `mode`, muestra saldo real | Integrar en generate button |
| `AiCreditConfirmationDialog` | Soporta `onDisableConfirmation` | Integrar con preferencia de confirmación |
| `AiCreditModeSelector` | Filtra modos por `hasAhorroMode`/`hasCompletoMode` | Integrar con estimate callback |
| `AiCreditConfirmationPreference` | Toggle persistente en localStorage | Integrar |
| `GoogleGenAI` | `ai.models.generateContent` con `gemini-2.5-flash` | Mismo modelo |
| JSON parse | `JSON.parse(aiText)` directo en monthly-planning | Mejorar con `extractJsonObjectFromAiText` (extrae de bloques ```json) |
| Quota/503 check | `/429\|RESOURCE_EXHAUSTED\|quota\|rate limit/i` | Igual, agregar `/503\|unavailable/i` |
| Error codes | `safeError` usa diccionario — nunca expone `err.message` crudo | Agregar nuevos códigos al mapa |

---

## 3. Actions implementadas

| Action | Estado | Descripción |
|---|---|---|
| `suggestTestPrepBlueprint(documentId, input?)` | ✅ | Genera blueprint con IA + runWithAiCredits, guarda en DB, cambia status a `blueprint_ready` |
| `saveTestPrepBlueprint(documentId, blueprint)` | ✅ | Guarda blueprint editado manualmente, sin créditos, valida schema |

---

## 4. Estructura del blueprint

| Elemento | Estado |
|---|---|
| `version: 1` | ✅ |
| `generated_at` (ISO) | ✅ |
| `source_summary` (type, subject, level, course, weeks) | ✅ |
| `material_goal` | ✅ |
| `estimated_total_questions` | ✅ |
| `estimated_total_points` | ✅ |
| `difficulty` | ✅ |
| `include_answers` | ✅ |
| `recommended_duration_minutes` | ✅ |
| `sections[]` (12 máx.) con section_id, order, title, question_type, topic, skill, question_count, points_per_question, difficulty, instructions, answer_expectation, requires_calculation_steps | ✅ |
| `answer_key_plan` (include_answer_key, explanation_level, steps, tips) | ✅ |
| `study_recommendations[]` (8 máx.) | ✅ |
| `teacher_review_checklist[]` (10 máx.) | ✅ |
| `quality_notes[]` (6 máx.) | ✅ |

---

## 5. Créditos IA

| Operación | Modo | Créditos | Estado |
|---|---|---:|---|
| `test_prep_suggest_blueprint` | Ahorro | 60 | ✅ En ai_operation_catalog STAGING |
| `test_prep_suggest_blueprint` | Estándar | 100 | ✅ |
| `test_prep_suggest_blueprint` | Completo | 180 | ✅ |

- Editar blueprint manual → **NO** descuenta créditos (`saveTestPrepBlueprint` no usa `runWithAiCredits`)
- Ver blueprint → **NO** descuenta créditos
- Refund automático si Gemini falla, JSON inválido o DB update falla (guard de `runWithAiCredits`)
- Nunca `return { ok: false }` dentro de `execute()` — siempre lanza `Error` para activar refund

---

## 6. Contexto usado por la IA

### Manual:
- `title`, `subject`, `level`, `source_type`
- `question_types`, `difficulty`, `include_answers`, `total_questions`, `total_points`
- `contents_text` (máx. 3000 chars via `compactText`)
- `objective_text` (máx. 800 chars)
- `skills_text` (máx. 800 chars)
- `instructions_text` (máx. 800 chars)

### Desde planificación mensual:
- Todo lo anterior
- `source_plan_id` → `monthly_plans.subject`, `monthly_plans.level`
- `source_week_ids` → `week_number`, `week_label`, `status`, `proposed_objectives` (300 chars), `proposed_content` (400 chars), `proposed_activities` (200 chars)
- Max 6 semanas procesadas
- `qualityNotes` agregadas si semana sin contenido o en estado `proposed`

### Datos privados excluidos:
- Nombres de estudiantes: ❌ no incluidos
- Diagnósticos: ❌ no incluidos
- API keys: ❌ no loggeadas
- Prompt completo: ❌ no loggeado
- Respuesta IA completa: ❌ no loggeada
- Documento completo: ❌ no loggeado

---

## 7. Prompt Gemini

Características:
- Instrucción explícita: `SOLO JSON válido, sin markdown, sin bloque ```json, sin texto antes/después`
- Especifica modo (Ahorro/Estándar/Completo) con descripción del nivel de detalle esperado
- Rango de preguntas por modo: Ahorro 10–12, Estándar 18–25, Completo 30–40
- Incluye estructura JSON esperada con tipos de datos
- Reglas pedagógicas: enfoque chileno, sin diagnóstico, diversificar habilidades cognitivas
- Si contenido insuficiente: generar estructura razonable + agregar `quality_notes`

---

## 8. Parseo y validación JSON

```typescript
function extractJsonObjectFromAiText(text): unknown
  // Limpia bloques ```json, extrae entre { y }, lanza TEST_PREP_BLUEPRINT_GENERATION_FAILED

function validateTestPrepBlueprint(value): TestPrepBlueprint
  // Valida version, material_goal, estimated_total_questions, sections[]
  // Normaliza todos los campos con fallbacks seguros
  // Máximos: 80 preguntas, 12 secciones, 40 preguntas/sección, 8 recomendaciones...

function normalizeBlueprintSection(value, index): TestPrepBlueprintSection
  // Normaliza cada sección con fallbacks
```

---

## 9. UI implementada

| Componente | Estado | Función |
|---|---|---|
| `TestPrepBlueprintPanel` | ✅ | Panel principal — estado vacío o blueprint completo con toggle de secciones |
| `TestPrepBlueprintGenerateButton` | ✅ | Botón generar/regenerar con modo selector, estimate box, confirmación y preferencia |
| `TestPrepBlueprintEditor` | ✅ | Editor JSON inline colapsable sin créditos |
| Integrado en `[id]/page.tsx` | ✅ | Entre `TestPrepDocumentEditForm` y sección "Preguntas" |

### Estados del panel:
- **Sin blueprint**: card con descripción + aviso "sin créditos al editar" + botón generar
- **Con blueprint**: resumen (preguntas, puntos, dificultad, duración), objetivo, secciones con collapse, plan respuestas, recomendaciones, checklist, quality_notes, next step info, botones regenerar y editar manual

---

## 10. Seguridad

- Usa service role: ❌ No
- Usa `getSession()`: ❌ No (`getUser()` correcto)
- Expone `err.message` crudo: ❌ No (siempre mapea a `ERROR_MESSAGES[code]`)
- Loggea prompt completo: ❌ No
- Loggea documento completo: ❌ No
- Loggea respuesta IA completa: ❌ No
- Inserta preguntas finales: ❌ No (`test_prep_questions` no tocado)
- Storage/export/share links: ❌ No
- Producción tocada: ❌ No
- Push: ❌ No

### Logs seguros implementados:
```
TEST_PREP_BLUEPRINT_START
TEST_PREP_BLUEPRINT_CONTEXT_READY
TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED
TEST_PREP_BLUEPRINT_EMPTY_RESPONSE
TEST_PREP_BLUEPRINT_JSON_EXTRACT_FAILED
TEST_PREP_BLUEPRINT_SCHEMA_INVALID
TEST_PREP_BLUEPRINT_DB_UPDATE_FAILED
TEST_PREP_BLUEPRINT_SUCCESS
```

---

## 11. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ compilado — `/app/preparacion-pruebas/[id]` OK |

---

## 12. Qué NO se implementó todavía

- Generación de preguntas finales (`test_prep_questions`): PROMPT 15.5
- Export DOCX/PDF: PROMPT 15.6
- Storage upload: PROMPT 15.6
- Share links: PROMPT 15.7
- Ruta pública `/compartir/material/[token]`: PROMPT 15.7
- Integración con Banco de preguntas: PROMPT 15.8
- Integración con Apoyo a estudiantes (`reinforcement`, `evaluation` source types): PROMPT 15.8

---

## 13. Riesgos pendientes

- `test_prep_suggest_blueprint` en `ai_operation_catalog` STAGING fue aplicado en PROMPT 15.1B. Se asume que los créditos correctos (60/100/180) están configurados. Si la aplicación en producción no incluye esta entrada, debe aplicarse migración 15.1 primero.
- El blueprint JSON se guarda sin índice de búsqueda — si en el futuro se necesita buscar por contenido del blueprint, requiere migración.

---

## 14. Próximo paso recomendado

**PROMPT 15.5** — Generación completa de preguntas finales con IA: usa el blueprint como base, llama `test_prep_generate_document`, inserta preguntas en `test_prep_questions`, actualiza status a `generated`.
