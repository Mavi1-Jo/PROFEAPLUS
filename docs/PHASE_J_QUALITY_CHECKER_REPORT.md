# PROFEA — Fase J: Quality Checker Pedagógico

**Fecha de implementación:** 2026-05-05  
**Rama:** `main`  
**Commit:** `feat: implement pedagogical quality checker`  
**Build:** ✅ 32 páginas | **Lint:** ✅ | **TypeScript:** ✅

---

## Qué se implementó

### J1 — Revisión pedagógica (`/app/revision-pedagogica`)

- Pegar cualquier texto para revisión IA bajo demanda explícita.
- Revisar comunicaciones, recursos, preguntas, sugerencias de reforzamiento y resúmenes semanales.
- Resultado: score 1.0–5.0, nivel de riesgo (bajo/medio/alto), hallazgos por categoría, sugerencias de acción, checklist pedagógico, versión mejorada editable.
- Copiar versión mejorada al portapapeles.
- Gestión de estados: draft → reviewed → applied → archived.
- Exploración pública sin sesión con banner demo.
- Protección auth en todas las acciones reales.

### J2 — Botón de revisión inline

Integrado en:

- Sugerencias de reforzamiento (`/app/reforzamiento`)
- Recursos pedagógicos (`/app/recursos`)
- Banco de preguntas (`/app/banco-preguntas`)

### J3 — Criterios de revisión IA

El modelo evalúa 8 dimensiones:

1. Claridad
2. Empatía
3. Tono profesional
4. Privacidad (sin datos sensibles)
5. Inclusión (sin estigmatización)
6. No diagnóstico (sin términos clínicos)
7. Coherencia pedagógica
8. Acciones concretas

---

## Archivos creados

| Archivo | Descripción |
|---|---|
| `supabase/migrations/20260505000000_quality_checks.sql` | Migración Fase J: tabla + RLS + índices + trigger |
| `src/app/actions/quality-checks.ts` | Server actions CRUD + revisión IA + revisión por fuente |
| `src/components/quality-checks/quality-check-form.tsx` | Formulario colapsable para pegar texto |
| `src/components/quality-checks/quality-check-list.tsx` | Lista con cards, checklist, hallazgos, versión mejorada, copiar |
| `src/components/quality-checks/quality-check-inline-button.tsx` | Botón reutilizable para integración en cualquier módulo |
| `src/app/app/revision-pedagogica/page.tsx` | Página server component |

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/app/app/layout.tsx` | Entrada "Revisión" + icono `ShieldCheck` en sidebar |
| `src/components/reinforcement/reinforcement-list.tsx` | `QualityCheckInlineButton` integrado |
| `src/components/resources/resource-list.tsx` | `QualityCheckInlineButton` integrado |
| `src/components/question-bank/question-bank-list.tsx` | `QualityCheckInlineButton` integrado |
| `docs/CURRENT_PROJECT_STATUS.md` | Fase J → ✅, migración agregada, pendientes actualizados |

---

## Migración

**Archivo:** `supabase/migrations/20260505000000_quality_checks.sql`

### Tabla `quality_checks`

- `source_type`: `custom | message | reinforcement | resource | question | report | weekly_summary`
- `risk_level`: `low | medium | high`
- `status`: `draft | reviewed | applied | archived`
- `findings`: JSONB array de hallazgos `{category, severity, issue, recommendation}`
- `suggestions`: JSONB array de acciones `{action, reason}`
- `checklist`: JSONB dict por dimensión `{passed, note}`
- 10 índices incluyendo 4 GIN en JSONB
- RLS owner-only (4 políticas)
- Trigger `set_updated_at` + `CREATE OR REPLACE FUNCTION` para instalación limpia

---

## Server actions

### `src/app/actions/quality-checks.ts`

| Función | Guard | Descripción |
|---|---|---|
| `getQualityChecks(filters?)` | Sin user → `[]` | Lista con filtros, excluye archived por defecto |
| `runQualityCheck(input)` | `getUser()` + `assertWithinPlanLimit` | Gemini 2.5 Flash · JSON estructurado · 8 criterios |
| `createManualQualityCheck(formData)` | Llama `runQualityCheck` | Wrapper para formulario |
| `updateQualityCheckStatus(id, status)` | `getUser()` → Unauthorized | Estados validados |
| `deleteQualityCheck(id)` | `getUser()` → Unauthorized | Delete con doble check user_id |
| `runQualityCheckForSource(input)` | `getUser()` → Unauthorized | Busca texto real por sourceType+sourceId |

### Fuentes soportadas por `runQualityCheckForSource`

| Fuente | Tabla | Campos usados |
|---|---|---|
| `reinforcement` | `reinforcement_suggestions` | `summary + ai_narrative` |
| `resource` | `teaching_resources` | `description + content_text` |
| `question` | `question_bank_items` | `question_text + answer_key + explanation` |
| `message` | `messages` | `output_text` |
| `weekly_summary` | `weekly_summaries` | `summary_text + narrative_text` |
| `report` | — | Error controlado: "aún no soportado" |

---

## UI

| Ruta / Componente | Sin sesión | Con sesión |
|---|---|---|
| `/app/revision-pedagogica` | ✅ Banner demo, form abre modal auth | ✅ Revisar cualquier texto, gestionar revisiones |
| `QualityCheckInlineButton` | ✅ Abre modal auth | ✅ Dispara revisión directa desde la card |

---

## IA bajo demanda

| Acción | Evento usage | Modelo |
|---|---|---|
| `runQualityCheck` | `run_quality_check` | gemini-2.5-flash |

- Solo se llama cuando el docente presiona explícitamente.
- `assertWithinPlanLimit` verificado antes de llamar Gemini.
- Output incluye: `overall_score`, `risk_level`, `findings[]`, `suggestions[]`, `checklist{}`, `improved_text`.
- La versión mejorada es un borrador editable, no se aplica automáticamente.

---

## Seguridad

| Ítem | Estado |
|---|---|
| `.env.local` no trackeado | ✅ |
| `GEMINI_API_KEY` solo server-side vía `process.env` | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` no usado en Fase J | ✅ |
| Claves hardcodeadas | ✅ Sin hallazgos |
| RLS owner-only en tabla nueva | ✅ |
| Server actions con `getUser()` guard | ✅ |
| No diagnóstico de estudiantes | ✅ Prompt prohíbe explícitamente |

---

## Pendientes para Fase K

- Documentos institucionales avanzados conectados a datos reales.
- Integración de `QualityCheckInlineButton` para comunicaciones guardadas (tabla `messages`).
- Posible revisión automática de documentos institucionales antes de finalizar.
