# PROMPT 15.5 — IA preguntas finales Preparación de pruebas

**Fecha:** 2026-05-25
**Rama:** `main`
**Commit base:** `793ff09` (feat: add manual blueprint creation)
**Commit PROMPT 15.5:** `f3be4d5`
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Implementar generación de preguntas finales con IA desde `blueprint_json`,
inserción en `test_prep_questions`, y UI de visualización/edición manual.

---

## 2. Compuerta blueprint real

| Campo | Valor |
|---|---|
| Documento | `d2566e31-886d-46db-82ac-9c149ed868da` |
| `has_blueprint` | `true` ✅ |
| `sections_count` | `4` ✅ |
| `status` | `blueprint_ready` ✅ |
| Verificado vía | `npx supabase db query --linked` |

---

## 3. Actions implementadas

| Action | Tipo | Créditos | Descripción |
|---|---|---|---|
| `generateTestPrepQuestions` | Server Action | Sí — `test_prep_generate_document` | Genera preguntas desde blueprint con Gemini |
| `updateTestPrepQuestion` | Server Action | No | Edición manual de pregunta |
| `deleteTestPrepQuestion` | Server Action | No | Eliminación manual de pregunta |

### Helpers internos añadidos

- `getQuestionRangeByMode(mode)` — rango de preguntas por modo
- `buildTestPrepQuestionsPrompt(args)` — prompt para Gemini
- `normalizeGeneratedQuestion(value, index)` — normaliza una pregunta generada
- `validateGeneratedQuestionsPayload(value)` — valida payload completo
- `generateGeminiTextForTestPrepQuestions(args)` — Gemini con SDK + REST fallback

### Tipos internos añadidos

- `GeneratedTestPrepQuestion`
- `GeneratedTestPrepQuestionsPayload`

---

## 4. JSON generado

El modelo Gemini genera un objeto con estructura:

```json
{
  "version": 1,
  "document_title": "...",
  "subject": "...",
  "level": "...",
  "total_questions": 20,
  "total_points": 20,
  "student_instructions": "...",
  "answer_key_title": "Clave de respuestas",
  "questions": [
    {
      "order_index": 0,
      "question_number": 1,
      "section_label": "Selección múltiple",
      "question_text": "...",
      "question_type": "alternatives",
      "options": [{"label": "A", "text": "..."}, ...],
      "correct_answer": "A",
      "explanation": "...",
      "calculation_steps": null,
      "difficulty": "medium",
      "topic": "...",
      "skill": "...",
      "points": 1
    }
  ]
}
```

---

## 5. Créditos IA

| Operación | Modo | Créditos |
|---|---|---:|
| `test_prep_generate_document` | Ahorro | 280 |
| `test_prep_generate_document` | Estándar | 520 |
| `test_prep_generate_document` | Completo | 950 |

Configurado en DB STAGING (matriz existente). No se modificó.

---

## 6. UI implementada

| Componente | Archivo | Función |
|---|---|---|
| `TestPrepQuestionsPanel` | `test-prep-questions-panel.tsx` | Panel principal: sin blueprint / sin preguntas / con preguntas |
| `TestPrepGenerateQuestionsButton` | `test-prep-generate-questions-button.tsx` | Botón con modo selector, estimado, confirmación y guard de reemplazo |
| `TestPrepQuestionCard` | `test-prep-question-card.tsx` | Card de pregunta con opciones, respuesta, explicación, cálculos, editar/eliminar |
| `TestPrepQuestionEditForm` | `test-prep-question-edit-form.tsx` | Formulario de edición manual inline |

### Página actualizada

`src/app/app/preparacion-pruebas/[id]/page.tsx`:
- Eliminada sección "Preguntas — próximamente"
- Añadido `<TestPrepQuestionsPanel>` después de `<TestPrepBlueprintPanel>`

---

## 7. Seguridad

| Check | Resultado |
|---|---|
| Usa `service_role` | ❌ No ✅ |
| Usa `getSession()` | ❌ No ✅ |
| Loggea prompt completo | ❌ No ✅ |
| Loggea preguntas/respuestas completas | ❌ No ✅ |
| Loggea API key | ❌ No ✅ |
| Storage / exports / share links | ❌ No ✅ |
| Producción tocada | ❌ No ✅ |

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 51 páginas compiladas |

---

## 9. Logs seguros

```text
TEST_PREP_GENERATE_QUESTIONS_START
TEST_PREP_GENERATE_QUESTIONS_MODEL_SELECTED
TEST_PREP_GENERATE_QUESTIONS_CONTEXT_READY
TEST_PREP_GENERATE_QUESTIONS_GEMINI_CALL_FAILED    (solo si falla)
TEST_PREP_GENERATE_QUESTIONS_SDK_TYPEERROR_FALLBACK (solo si TypeError)
TEST_PREP_GENERATE_QUESTIONS_REST_FALLBACK_FAILED  (solo si REST falla)
TEST_PREP_GENERATE_QUESTIONS_EMPTY_RESPONSE        (solo si vacío)
TEST_PREP_GENERATE_QUESTIONS_RESPONSE_RECEIVED
TEST_PREP_GENERATE_QUESTIONS_JSON_EXTRACT_FAILED   (solo si parse falla)
TEST_PREP_GENERATE_QUESTIONS_SCHEMA_INVALID        (solo si schema inválido)
TEST_PREP_GENERATE_QUESTIONS_DB_INSERT_FAILED      (solo si DB falla)
TEST_PREP_GENERATE_QUESTIONS_SUCCESS
```

---

## 10. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-6rstlwqe5-mavi-innovaitions-projects.vercel.app` |
| Target | `null` ✅ |
| Producción tocada | ❌ NO ✅ |

---

## 11. QA real — pendiente verificación manual

URL de prueba:
`https://profeaplus-6rstlwqe5-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`

### SQL de verificación post-QA

```sql
select id, title, status, total_questions, total_points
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

---

## 12. Qué NO se implementó todavía

| Funcionalidad | Estado |
|---|---|
| Export DOCX/PDF | ❌ No implementado |
| Supabase Storage upload | ❌ No implementado |
| `test_prep_exports` | ❌ No implementado |
| Share links / ruta pública | ❌ No implementado |
| Banco de preguntas | ❌ No implementado |
| Ajuste con IA de preguntas | ❌ No implementado |
| Regenerar sección con IA | ❌ No implementado |
| Publicación del documento | ❌ No implementado |

---

## 13. Riesgos / pendientes

- Gemini aún puede estar con cuota limitada en STAGING. Si falla, los créditos hacen refund automáticamente.
- El modo `completo` genera hasta 40 preguntas; si el modelo retorna más de 60, se truncan.
- `options` para tipos que no son `alternatives`/`true_false` se guarda como `null` — la UI las ignora correctamente.
- Si el usuario usa modo Ahorro con blueprint de 30 preguntas, Gemini puede generar 10–12 sintetizando secciones. El blueprint no se modifica.

---

## 14. Próximo paso recomendado

**PROMPT 15.6** — Exportación DOCX del material (documento Word formateado con preguntas, instrucciones y clave de respuestas al final si `include_answers = true`). Usar `docx` o `officegen` desde una API Route de Next.js + Supabase Storage para almacenar el archivo.
