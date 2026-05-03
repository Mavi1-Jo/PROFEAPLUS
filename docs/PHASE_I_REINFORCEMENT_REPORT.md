# PROFEA — Fase I: Reforzamiento automático

**Fecha de implementación:** 2026-05-04  
**Última actualización:** 2026-05-04 (hardening 3.1)  
**Rama:** `main`  
**Commit inicial:** `feat: implement reinforcement suggestions`  
**Commit hardening:** `fix: harden reinforcement suggestions with real evidence`  
**Build:** ✅ 31 páginas | **Lint:** ✅ | **TypeScript:** ✅

---

## Hardening 3.1 — Correcciones aplicadas

El hardening posterior al commit inicial corrigió las siguientes brechas:

| Brecha | Corrección |
|---|---|
| Evidencia real no usada en IA | `generateReinforcementSuggestion` llama `getReinforcementEvidence` automáticamente |
| Preguntas recomendadas vacías | Nuevo helper `getRelatedQuestionIds` consulta `question_bank_items` activos |
| Recursos recomendados vacíos | Nuevo helper `getRelatedResourceIds` consulta `teaching_resources` activos |
| Evento `generate_reinforcement` | Corregido a `generate_reinforcement_suggestion` (assertWithinPlanLimit + usage_events) |
| Evidence card no montado | `ReinforcementEvidenceCard` ahora se renderiza en `page.tsx` con datos reales |
| Formulario sin acciones manuales | Campo `suggested_actions` (textarea, una acción por línea) agregado al form |
| Firma incorrecta en `getReinforcementEvidence` | Ahora acepta `{courseId, studentId, evaluationId}` y retorna `summary` |
| Estados de tasks incorrectos | Corregido de `pending` a `open/in_progress` (estados reales de `teacher_tasks`) |
| Evidence card solo con datos | Ahora muestra siempre, con mensaje informativo si está vacío |

---

## Qué se implementó

### I1 — Sugerencias de reforzamiento (`/app/reforzamiento`)

- Generar sugerencias de reforzamiento con IA bajo demanda explícita.
- Crear sugerencias manualmente: título, resumen, asignatura, nivel, OA, notas del docente.
- Listado con tarjetas: título, resumen, badge de estado, badge IA, acciones sugeridas expandibles, narrativa IA, notas editables inline.
- Gestión de estados: `draft` → `reviewed` → `applied`. Archivar y eliminar.
- Notas del docente: editables directamente en la tarjeta sin modal.
- Exploración pública sin sesión con banner demo.
- Protección auth en todas las acciones reales.

---

## Archivos creados

| Archivo | Descripción |
|---|---|
| `supabase/migrations/20260504000000_reinforcement_suggestions.sql` | Migración Fase I: tabla + RLS + índices + trigger |
| `src/app/actions/reinforcement.ts` | Server actions CRUD + generación IA + evidencia |
| `src/components/reinforcement/generate-reinforcement-button.tsx` | Generador IA colapsable |
| `src/components/reinforcement/reinforcement-form.tsx` | Formulario manual colapsable |
| `src/components/reinforcement/reinforcement-list.tsx` | Lista con tarjetas, estados, notas inline |
| `src/components/reinforcement/reinforcement-evidence-card.tsx` | Tarjeta de evidencia (alertas, tareas, notas) |
| `src/app/app/reforzamiento/page.tsx` | Página server component |

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/app/app/layout.tsx` | Agregada entrada "Reforzamiento" al sidebar desktop (icono: Target) |
| `docs/CURRENT_PROJECT_STATUS.md` | Fase I → ✅ Implementado, migración agregada a tabla, pendientes actualizados |

---

## Migración

**Archivo:** `supabase/migrations/20260504000000_reinforcement_suggestions.sql`

### Tabla `reinforcement_suggestions`

- Campos: `id`, `user_id`, `course_id`, `student_id`, `evaluation_id`, `alert_id`, `teacher_task_id`, `title`, `summary`, `subject`, `level`, `learning_objective`, `evidence_json`, `suggested_actions`, `recommended_question_ids`, `recommended_resource_ids`, `teacher_notes`, `ai_narrative`, `source_type`, `status`, `metadata`, `created_at`, `updated_at`.
- Checks: `source_type IN ('manual', 'ai', 'deterministic')`, `status IN ('draft', 'reviewed', 'applied', 'archived')`.
- Índices: `user_id+created_at`, `course_id`, `student_id`, `evaluation_id`, `status`, `subject`, GIN `evidence_json`, GIN `suggested_actions`, GIN `metadata`.
- RLS: SELECT/INSERT/UPDATE/DELETE own (`auth.uid() = user_id`).
- Trigger: reutiliza `public.set_updated_at()` de Fase H.

---

## Server actions

### `src/app/actions/reinforcement.ts`

| Función | Guard | Descripción |
|---|---|---|
| `getReinforcementSuggestions(filters?)` | Sin user → `[]` | Lista con filtros opcionales, excluye archived por defecto |
| `getReinforcementEvidence(studentId?)` | Sin user → vacío | Carga alertas abiertas, pendientes y gradebook del alumno |
| `createManualReinforcementSuggestion(formData)` | `getUser()` → Unauthorized | Inserta con `source_type: "manual"` |
| `generateReinforcementSuggestion(input)` | `getUser()` + `assertWithinPlanLimit` | Gemini 2.5 Flash · JSON estructurado · acciones sugeridas |
| `updateReinforcementSuggestionStatus(id, status)` | `getUser()` → Unauthorized | Cambia estado con validación |
| `updateReinforcementTeacherNotes(id, notes)` | `getUser()` → Unauthorized | Actualiza notas del docente |
| `deleteReinforcementSuggestion(id)` | `getUser()` → Unauthorized | Delete con `user_id` doble check |

---

## UI y exploración pública

| Ruta | Sin sesión | Con sesión |
|---|---|---|
| `/app/reforzamiento` | ✅ Banner demo, lista vacía, formularios abren modal auth | ✅ CRUD completo, generación IA, estados, notas |

### Patrón auth en componentes

Todos los componentes de Fase I usan el patrón estándar:
```ts
const { isAuthenticated, isLoading } = useAuth();
const [authDialogOpen, setAuthDialogOpen] = useState(false);
function requireAuth(): boolean {
  if (isLoading) { toast.info("..."); return false; }
  if (!isAuthenticated) { setAuthDialogOpen(true); return false; }
  return true;
}
// catch: if (isAuthError(err)) { setAuthDialogOpen(true); return; }
// botones: type="button"
```

---

## IA bajo demanda

| Acción | Evento usage | Modelo |
|---|---|---|
| `generateReinforcementSuggestion` | `generate_reinforcement` | gemini-2.5-flash |

- Solo se llama cuando el docente presiona el botón explícitamente.
- `assertWithinPlanLimit()` verificado antes de llamar Gemini.
- Output incluye: `title`, `summary`, `ai_narrative`, `suggested_actions[]` (acción + descripción).
- Todo output es editable y queda como borrador del docente.

---

## Seguridad

| Ítem | Estado |
|---|---|
| `.env.local` no trackeado | ✅ |
| `GEMINI_API_KEY` solo en server actions vía `process.env` | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` no usado en Fase I | ✅ |
| Claves hardcodeadas | ✅ Sin hallazgos |
| RLS owner-only en tabla nueva | ✅ |
| Server actions con `getUser()` guard | ✅ |

---

## Pendientes para Fase J

- Quality checker pedagógico: revisar borradores de comunicaciones y sugerencias antes de enviar.
- Posible integración con `reinforcement_suggestions` para validar que las sugerencias sean pedagógicamente correctas.
- Tabla `quality_checks` (nueva migración en Fase J).
