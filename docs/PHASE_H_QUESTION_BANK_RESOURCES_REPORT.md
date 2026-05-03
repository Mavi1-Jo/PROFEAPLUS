# PROFEA — Fase H: Banco de preguntas + Biblioteca de recursos

**Fecha de implementación:** 2026-05-03  
**Rama:** `main`  
**Commit:** `feat: implement question bank and teaching resources`  
**Build:** ✅ 30 páginas | **Lint:** ✅ | **TypeScript:** ✅

---

## Qué se implementó

### H1 — Banco de preguntas (`/app/banco-preguntas`)

- Crear preguntas manualmente con tipo, dificultad, asignatura, nivel, OA, habilidad, pauta y explicación.
- Generar preguntas con IA bajo demanda explícita (hasta 10 por llamada).
- Listado con tarjetas expandibles: texto completo, pauta, explicación, tags, dificultad, tipo, origen.
- Archivar preguntas (cambio de estado a `archived`).
- Eliminar preguntas con confirmación.
- Exploración pública sin sesión con banner demo.
- Protección auth en todas las acciones reales.

### H2 — Biblioteca de recursos (`/app/recursos`)

- Crear recursos pedagógicos manualmente: actividad, guía, lectura, video, enlace, estrategia, etc.
- Generar recursos con IA bajo demanda explícita.
- Listado con tarjetas: título, descripción, contenido expandible, URL, tags, tipo, origen.
- Archivar y eliminar recursos.
- Exploración pública sin sesión con banner demo.
- Protección auth en todas las acciones reales.

---

## Archivos creados

| Archivo | Descripción |
|---|---|
| `supabase/migrations/20260503000000_question_bank_resources.sql` | Migración Fase H: tablas + RLS + índices + trigger |
| `src/app/actions/question-bank.ts` | Server actions CRUD + generación IA banco de preguntas |
| `src/app/actions/resources.ts` | Server actions CRUD + generación IA recursos |
| `src/components/question-bank/question-bank-form.tsx` | Formulario manual colapsable |
| `src/components/question-bank/question-bank-list.tsx` | Lista con tarjetas expandibles |
| `src/components/question-bank/generate-questions-button.tsx` | Generador IA colapsable |
| `src/components/resources/resource-form.tsx` | Formulario manual colapsable |
| `src/components/resources/resource-list.tsx` | Lista con tarjetas expandibles |
| `src/components/resources/generate-resource-button.tsx` | Generador IA colapsable |
| `src/app/app/banco-preguntas/page.tsx` | Página server component |
| `src/app/app/recursos/page.tsx` | Página server component |

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/app/app/layout.tsx` | Agregadas entradas "Banco" y "Recursos" al sidebar desktop |
| `docs/CURRENT_PROJECT_STATUS.md` | Fase H → ✅ Implementado |

---

## Migración

**Archivo:** `supabase/migrations/20260503000000_question_bank_resources.sql`

### Función compartida
- `public.set_updated_at()` — trigger seguro con `SET search_path = public`, `SECURITY INVOKER`.

### Tabla `question_bank_items`
- Campos: `id`, `user_id`, `course_id`, `source_evaluation_id`, `question_text`, `answer_key`, `explanation`, `question_type`, `subject`, `level`, `learning_objective`, `skill`, `difficulty`, `tags`, `source_type`, `status`, `metadata`, `created_at`, `updated_at`.
- Checks: `question_type`, `difficulty`, `source_type`, `status`.
- Índices: `user_id+created_at`, `course_id`, `subject`, `difficulty`, `status`, GIN `tags`, GIN `metadata`.
- RLS: SELECT/INSERT/UPDATE/DELETE own (`auth.uid() = user_id`).
- Trigger: `set_updated_at` en UPDATE.

### Tabla `teaching_resources`
- Campos: `id`, `user_id`, `course_id`, `student_id`, `title`, `description`, `resource_type`, `subject`, `level`, `learning_objective`, `content_text`, `url`, `tags`, `source_type`, `status`, `metadata`, `created_at`, `updated_at`.
- Checks: `resource_type`, `source_type`, `status`.
- Índices: `user_id+created_at`, `course_id`, `student_id`, `subject`, `resource_type`, `status`, GIN `tags`, GIN `metadata`.
- RLS: SELECT/INSERT/UPDATE/DELETE own.
- Trigger: `set_updated_at` en UPDATE.

---

## Server actions

### `src/app/actions/question-bank.ts`

| Función | Guard | Descripción |
|---|---|---|
| `getQuestionBankItems(filters?)` | Sin user → `[]` | Lista con filtros opcionales |
| `createQuestionBankItem(formData)` | `getUser()` → Unauthorized | Insertar con `source_type: "manual"` |
| `updateQuestionBankItem(id, formData)` | `getUser()` → Unauthorized | Actualizar propio |
| `archiveQuestionBankItem(id)` | `getUser()` → Unauthorized | Status → `"archived"` |
| `deleteQuestionBankItem(id)` | `getUser()` → Unauthorized | Delete con `user_id` doble check |
| `generateQuestionBankItems(input)` | `getUser()` + `assertWithinPlanLimit` | Gemini 2.5 Flash · JSON estructurado · max 10 |

### `src/app/actions/resources.ts`

| Función | Guard | Descripción |
|---|---|---|
| `getTeachingResources(filters?)` | Sin user → `[]` | Lista con filtros opcionales |
| `createTeachingResource(formData)` | `getUser()` → Unauthorized | Insertar con `source_type: "manual"` |
| `updateTeachingResource(id, formData)` | `getUser()` → Unauthorized | Actualizar propio |
| `archiveTeachingResource(id)` | `getUser()` → Unauthorized | Status → `"archived"` |
| `deleteTeachingResource(id)` | `getUser()` → Unauthorized | Delete con `user_id` doble check |
| `generateTeachingResource(input)` | `getUser()` + `assertWithinPlanLimit` | Gemini 2.5 Flash · JSON estructurado |

---

## UI y exploración pública

| Ruta | Sin sesión | Con sesión |
|---|---|---|
| `/app/banco-preguntas` | ✅ Banner demo, lista vacía, formularios abren modal auth | ✅ CRUD completo, generación IA |
| `/app/recursos` | ✅ Banner demo, lista vacía, formularios abren modal auth | ✅ CRUD completo, generación IA |

### Patrón auth en componentes

Todos los componentes de Fase H usan el patrón estándar:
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
| `generateQuestionBankItems` | `generate_question_bank` | gemini-2.5-flash |
| `generateTeachingResource` | `generate_teaching_resource` | gemini-2.5-flash |

- Solo se llama cuando el docente presiona el botón explícitamente.
- No se llama automáticamente al cargar páginas.
- `assertWithinPlanLimit()` verificado antes de llamar Gemini.
- Todo output es editable y queda como borrador del docente.

---

## Seguridad

| Ítem | Estado |
|---|---|
| `.env.local` no trackeado | ✅ |
| `supabase/.temp/` no trackeado | ✅ |
| `GEMINI_API_KEY` solo en server actions vía `process.env` | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` no usado en Fase H | ✅ |
| Claves hardcodeadas | ✅ Sin hallazgos |
| RLS owner-only en tablas nuevas | ✅ |
| Server actions con `getUser()` guard | ✅ |

---

## Pendientes para Fase I

- Reforzamiento automático por alumno: sugerencias personalizadas basadas en historial de alertas y gradebook.
- Posible uso de `teaching_resources` como fuente de sugerencias de reforzamiento.
- Posible uso de `question_bank_items` para generar evaluaciones de reforzamiento.
- Tabla `reinforcement_suggestions` (nueva migración en Fase I).
