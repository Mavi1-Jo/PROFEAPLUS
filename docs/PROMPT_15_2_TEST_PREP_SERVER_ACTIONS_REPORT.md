# PROMPT 15.2 — Server actions CRUD Preparación de pruebas

**Fecha:** 2026-05-24  
**Estado:** COMPLETADO ✅  
**Commit base:** `6a698d2 docs: record test prep staging migration execution`  
**Archivo creado:** `src/app/actions/test-prep.ts`

---

## 1. Objetivo

Implementar server actions CRUD base para el módulo "Preparación de pruebas" sobre la tabla principal `public.test_prep_documents`. Sin IA, sin storage, sin exports funcionales, sin UI todavía.

---

## 2. Auditoría previa

| Área | Hallazgo | Decisión |
|---|---|---|
| Patrón `"use server"` | Todos los actions files usan `"use server"` en línea 1 | Seguir igual |
| `createClient` | `@/lib/supabase/server.ts` — async, retorna `SupabaseClient` de `@supabase/ssr` | Importar igual |
| `ActionResult<T>` | Definido localmente en `monthly-planning.ts` como `{ ok: true; data: T } \| { ok: false; error: string }` | Definir local con `code?: string` adicional |
| Obtener usuario | `supabase.auth.getUser()` — NO `getSession()` | Seguir igual |
| Ownership de `course_id` | Query explícita `.eq("user_id", user.id)` antes de usar el ID | Seguir igual |
| `DATA_LIMITS` | Centralizado en `@/lib/data-limits.ts` | Definir constantes locales para test prep (no tocar shared) |
| `revalidatePath` | Usado en todas las actions mutantes | Incluir para rutas `/app/preparacion-pruebas` |
| `courses` tabla | Columnas: `id, user_id, name, level, school_name` — NO tiene `subject` | Tipo de curso ajustado: sin `subject` |
| `monthly_plan_weeks` | Tiene `user_id` propio — se puede filtrar por `user_id` directamente | Usado en `assertMonthlyWeeksOwnership` |
| Errores | No retornar `error.message` crudo — mensajes de usuario controlados | Implementado con `ERROR_MESSAGES` + `safeError()` |

---

## 3. Actions implementadas

| Action | Estado | Descripción |
|---|---|---|
| `getTestPrepCreationContext()` | ✅ | Retorna cursos, planificaciones activas y semanas aprobadas del usuario |
| `getTestPrepDocuments(filters?)` | ✅ | Lista de documentos; excluye archivados por default; acepta `includeArchived` |
| `getTestPrepDocument(documentId)` | ✅ | Detalle con preguntas (ordenadas por `order_index`) y exports (sin `storage_path`) |
| `createTestPrepDocument(input)` | ✅ | Crea documento en `status: draft`, valida todos los campos y ownership |
| `updateTestPrepDocument(id, input)` | ✅ | Actualización parcial campo a campo; bloquea archived/published |
| `archiveTestPrepDocument(id)` | ✅ | Cambia `status = archived`; no borra físicamente |
| `deleteTestPrepDocument(id)` | ✅ | Hard delete; bloquea si published o si hay exports ready |
| `duplicateTestPrepDocument(id)` | ✅ | Clona metadata + `blueprint_json`; nuevo `status = draft/blueprint_ready`; sin preguntas/exports/links |

---

## 4. Validaciones input

| Campo | Validación |
|---|---|
| `title` | Required, min 3, max 160 chars |
| `subject` | Required, min 2, max 120 chars |
| `level` | Optional, max 80 chars |
| `contents_text` | Optional, max 6000 chars |
| `objective_text` | Optional, max 2000 chars |
| `skills_text` | Optional, max 2000 chars |
| `instructions_text` | Optional, max 3000 chars |
| `study_tips_text` | Optional, max 3000 chars |
| `credit_mode` | Debe ser `ahorro\|standard\|completo` |
| `source_type` | Debe ser `manual\|monthly_plan\|reinforcement\|evaluation`; los últimos dos lanzan `SOURCE_TYPE_NOT_IMPLEMENTED` |
| `difficulty` | Debe ser `easy\|mixed\|hard` |
| `question_types` | Solo acepta los 11 tipos permitidos; deduplica con `Set` |
| `total_questions` | Entre 0 y 80 |
| `total_points` | Entre 0 y 200 |
| `source_week_ids` | Máximo 6; deduplica; valida formato UUID; requiere `source_plan_id` si `source_type = monthly_plan` |

---

## 5. Validación ownership

| Recurso | Validación explícita |
|---|---|
| `course_id` | `assertCourseOwnership`: query `courses WHERE id = courseId AND user_id = userId` — error si no existe |
| `source_plan_id` | `assertMonthlyPlanOwnership`: query `monthly_plans WHERE id = planId AND user_id = userId` — error si no existe |
| `source_week_ids` | `assertMonthlyWeeksOwnership`: query `monthly_plan_weeks WHERE id IN weekIds AND plan_id = planId AND user_id = userId` — verifica que `count(retornado) === count(solicitado)` (detecta semanas de otro plan o duplicados filtrados) |
| IDs duplicados | `normalizeUuidArray` usa `Set` — los duplicados se eliminan antes de la validación |
| Semanas de otro plan | Detectado porque el count del JOIN no coincide con la cantidad solicitada |

---

## 6. Seguridad multi-tenant

- **RLS como defensa adicional:** todas las queries incluyen `.eq("user_id", user.id)` además del RLS de la DB
- **No service role:** solo `NEXT_PUBLIC_SUPABASE_ANON_KEY` vía `createClient()`
- **No `getSession()`:** se usa `getUser()` que verifica el token contra el servidor
- **No errores técnicos expuestos:** `safeError()` mapea errores a mensajes de usuario controlados; el `code` es para el frontend, no contiene datos internos
- **`token_hash` nunca retornado:** `getTestPrepDocument` no incluye `test_prep_share_links`; `storage_path` solo visible para el propietario autenticado en exports summary
- **`resolveErrorCode`:** solo mapea codes conocidos; cualquier error desconocido se convierte en `UNKNOWN_ERROR`

---

## 7. Qué NO se implementó todavía

- **UI:** sin páginas ni componentes
- **IA:** sin `runWithAiCredits`, sin `test_prep_suggest_blueprint`, sin `test_prep_generate_document`
- **Créditos IA:** ninguna deducción
- **Preguntas CRUD:** sin acciones para `test_prep_questions`
- **Storage:** sin upload, sin signed URLs
- **Exports:** tabla consultada solo como metadata; sin generación de DOCX/PDF
- **Share links:** sin `test_prep_share_links` CRUD
- **Ruta pública `/compartir/material/[token]`:** no implementada
- **Integración banco de preguntas:** no implementada
- **Integración reforzamiento/evaluaciones:** bloqueado por `SOURCE_TYPE_NOT_IMPLEMENTED`

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 49 páginas, Compiled successfully in ~4s |

---

## 9. Riesgos pendientes

| Riesgo | Acción requerida |
|---|---|
| `deleteTestPrepDocument` con exports en Storage | Bloqueado si hay exports `status = ready`. Cuando se implemente Storage en PROMPT 15.6, añadir cleanup de archivos antes del delete. |
| `archiveTestPrepDocument` con share links activos | Archivado no revoca links. En PROMPT 15.7 agregar revocación automática de links al archivar si corresponde. |
| `duplicateTestPrepDocument` con `blueprint_json` | El blueprint duplicado puede tener referencias a semanas o contenidos del original. La IA debe regenerar desde el nuevo contexto en PROMPT 15.4. |
| `source_week_ids` de plan archivado | No se valida el status del plan ni de las semanas al crear/actualizar — una semana `proposed` puede referenciarse. Considera validar `status IN ('approved', 'generated', 'in_use', 'completed')` si se requiere en PROMPT 15.4. |

---

## 10. Próximo paso recomendado

**PROMPT 15.3** — UI wizard + biblioteca para "Preparación de pruebas": crear rutas `/app/preparacion-pruebas` y `/app/preparacion-pruebas/[id]`, componentes de listado, wizard de creación y detalle de documento. Las server actions de este prompt están listas para consumirse desde el cliente.
