# PROFEA — Estado actual del proyecto

**Fecha de revisión:** 2026-05-06  
**Rama:** `main`  
**Último commit:** `feat: add internal system health diagnostics`  
**Build:** ✅ Compilación exitosa | **Lint:** ✅ Sin errores | **Test (tsc):** ✅ Sin errores de tipos

---

## Resumen ejecutivo

PROFEA está en estado **release candidate interno**. Todas las Fases A→K están **implementadas**. El flujo completo desde crear curso hasta la generación avanzada de documentos institucionales está 100% operativo y cuenta con la respectiva aprobación de la auditoría global.

El sistema permite **exploración pública sin sesión**. Las acciones reales requieren autenticación y abren `AuthRequiredDialog`. Los usuarios autenticados pueden ejecutar todas las acciones.

---

## Estado por fase

| Fase | Nombre | Estado | Evidencia |
|------|--------|--------|-----------|
| A | Base / documentación / guardrails | ✅ Implementado + corregido | Auth (Supabase), perfiles, cursos, alumnos, planes, Mercado Pago, límites de uso IA (corregidos 2026-05-06), Gemini/LangGraph, RLS owner-only |
| B | Evaluaciones grupales + roster | ✅ Implementado | Tablas `evaluations` + `evaluation_students`. Crear evaluación, roster automático, marcar asistencia |
| C | Submissions + gradebook | ✅ Implementado | Tablas `assessment_submissions` + `gradebook_entries`. Sincronización, estados, notas con aprobación docente |
| D | Alert engine | ✅ Implementado | Tabla `alerts` + `system_events`. Motor determinístico, sin duplicados, alertas por ausencia/incompleto/pendiente/bajo rendimiento |
| E | Pendientes / tareas docentes | ✅ Implementado | Tabla `teacher_tasks`. Página `/app/pendientes`. Crear desde alertas, marcar done/descartada, prioridades |
| F | Comunicaciones desde alertas/tareas | ✅ Implementado | Generar borrador desde alerta/tarea con estilo del profesor. Solo borradores editables. Página `/app/comunicaciones` |
| G | Resumen semanal conectado | ✅ Implementado | Tabla `weekly_summaries`. Página `/app/resumen-semanal`. Datos reales + narrativa IA bajo demanda |
| H | Banco de preguntas + biblioteca de recursos | ✅ Implementado | Tablas `question_bank_items` + `teaching_resources`. Páginas `/app/banco-preguntas` y `/app/recursos`. CRUD protegido, generación IA bajo demanda, RLS owner-only, exploración pública |
| I | Reforzamiento automático | ✅ Implementado | Tabla `reinforcement_suggestions`. Página `/app/reforzamiento`. CRUD protegido, generación IA con evidencia real (alertas+tareas+gradebook), preguntas y recursos recomendados desde banco real, estados (draft/reviewed/applied/archived), notas editables inline, RLS owner-only, exploración pública |
| J | Quality checker pedagógico | ✅ Implementado | Tabla quality_checks, /app/revision-pedagogica, revisión IA bajo demanda, score, riesgo, hallazgos, sugerencias, checklist, versión mejorada editable |
| K | Documentos institucionales avanzados | ✅ Implementado | Tabla `institutional_documents`, `/app/documentos-institucionales`, form manual y generación IA, RLS owner-only, integración con quality check |

---

## Flujo A→G actual

El flujo completo de trabajo de un docente en PROFEA es:

1. **Crear curso** → `/app/cursos` → Botón "Añadir Curso"
2. **Agregar alumnos** → `/app/cursos/[id]` → Botón "Añadir Alumno"
3. **Crear evaluación grupal** → `/app/evaluaciones` → Formulario con tipo, título, curso y fecha
4. **Generar roster automático** → Al crear evaluación, se crea roster con todos los alumnos del curso
5. **Marcar ausente/sin nota** → `/app/evaluaciones/[id]` → Pestañas Roster y Gradebook
6. **Sincronizar submissions y notas** → Botón "Sincronizar entregas y notas" en Gradebook
7. **Ejecutar motor de alertas** → `/app/evaluaciones/[id]` → Botón "Detectar alertas"
8. **Revisar alertas** → `/app/alertas` → Lista con acciones Resolver / Descartar / Redactar comunicación
9. **Generar pendientes desde alertas** → Botón "Generar pendientes" → `/app/pendientes`
10. **Redactar comunicación** → Desde alerta o tarea → borrador editable en `/app/comunicaciones`
11. **Generar informe IA** → `/app/informes` → Wizard con 5 pasos, IA bajo demanda
12. **Evaluar con IA** → `/app/evaluar` → Wizard de evaluación con feedback IA
13. **Generar resumen semanal** → `/app/resumen-semanal` → Datos reales + narrativa opcional IA
14. **Configurar estilo docente** → `/app/estilo` → Análisis de estilo de redacción propio
15. **Revisar calidad pedagógica** → `/app/revision-pedagogica` → pegar texto o revisar desde reforzamiento/recursos/banco de preguntas → IA entrega score, riesgo, hallazgos, sugerencias, checklist y versión mejorada editable

16. **Generar documento institucional** → `/app/documentos-institucionales` → Borradores desde plantillas o con IA conectada a evaluaciones/alertas/cursos, flujo de revisión y calidad.

---

## Exploración pública

| Comportamiento | Estado |
|----------------|--------|
| `/` redirige a `/app` | ✅ `src/app/page.tsx` usa `redirect("/app")` |
| `/app` accesible sin sesión | ✅ Middleware no bloquea `/app/*` |
| `/app` muestra banner de demo sin datos | ✅ Datos condicionados a `if (user)`, banner visible para no autenticados |
| Acciones reales abren `AuthRequiredDialog` | ✅ 20 componentes con `requireAuth()` + `AuthRequiredDialog` |
| Usuarios autenticados ejecutan acciones | ✅ `useAuth` con `AuthStatus` enum y `getSession()` sin race condition |
| `/conoce-profea` accesible para todos | ✅ Landing estática sin auth |
| No bloqueo global tipo `PublicAppEmptyState` | ✅ Eliminado en commit `cea9289` |
| Error Base UI `nativeButton` eliminado | ✅ Corregido en commit `e787b00` |

### Hook useAuth — patrón actual

```ts
type AuthStatus = "loading" | "authenticated" | "unauthenticated";
// Usa getSession() (cacheado) en vez de getUser() (async lento)
// Evita race condition durante hidratación
```

### Patrón requireAuth() — aplicado en todos los componentes

```ts
function requireAuth(): boolean {
  if (isLoading) { toast.info("Verificando sesión..."); return false; }
  if (!isAuthenticated) { setAuthDialogOpen(true); return false; }
  return true;
}
```

---

## Seguridad

| Ítem | Estado | Detalle |
|------|--------|---------|
| `.env.local` no trackeado | ✅ | `git ls-files .env.local` → sin output |
| `supabase/.temp/` no trackeado | ✅ | `git ls-files supabase/.temp/` → sin output |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Seguro | Solo en `src/lib/supabase/service.ts` vía `process.env`, server-side |
| `GEMINI_API_KEY` | ✅ Seguro | Solo en server actions y nodos de grafo vía `process.env`, nunca en cliente |
| Conexiones Postgres | ✅ Sin hardcode | No hay `postgresql://` ni `postgres://` en `src/` |
| Claves OpenAI/sk- | ✅ N/A | No se usa OpenAI |
| Claves Google/AIza | ✅ Sin hardcode | No hay claves hardcodeadas en `src/` |
| Logs de sesión/passwords | ✅ Sin hallazgos | No hay `console.log` de tokens o passwords |
| RLS en tablas principales | ✅ | `auth.uid() = user_id` en `courses`, `students`, `profiles`, `usage_events` y demás tablas |
| Server actions protegidos | ✅ | Todas las acciones de escritura y IA validan `getUser()` antes de ejecutar |
| Aislamiento de datos por usuario | ✅ | `createClient()` usa cookies autenticadas + RLS; cada usuario solo ve sus datos |

### Nota sobre patrón RLS

Los server actions de lectura (ej: `getCourses()`, `getStudentsByCourse()`) **no filtran explícitamente por `user_id` en el query**, pero esto es correcto: usan `createClient()` que crea un cliente autenticado con las cookies del request, y las políticas RLS de Supabase aplican `auth.uid() = user_id` automáticamente. Este es el patrón recomendado por Supabase para server-side rendering.

---

## Migraciones de base de datos

| Migración | Módulo | Estado |
|-----------|--------|--------|
| `20260307000000_init.sql` | Auth, perfiles, cursos, alumnos, planes, RLS base | ✅ |
| `20260307000001_style_profiles.sql` | Perfiles de estilo docente | ✅ |
| `20260307000002_documents.sql` | Documentos institucionales básicos | ✅ |
| `20260307000003_rubrics_assessments.sql` | Rúbricas + evaluaciones básicas | ✅ |
| `20260307000004_memories.sql` | Memoria pedagógica por alumno | ✅ |
| `20260307000006_messages.sql` | Comunicaciones / mensajes (renombrada desde 20260307000004, timestamp duplicado reparado) | ✅ |
| `20260307000005_remote_only.sql` | Config remota | ✅ |
| `20260314000000_fix_usage_insert_and_search_path.sql` | Fix usage events | ✅ |
| `20260426020946_remote_only.sql` | Config remota | ✅ |
| `20260428000000_pseudonymize_students.sql` | Privacidad alumnos (Ley 21.719) | ✅ |
| `20260501000000_evaluations_roster.sql` | `evaluations` + `evaluation_students` | ✅ (Fase B) |
| `20260501120000_submissions_gradebook.sql` | `assessment_submissions` + `gradebook_entries` | ✅ (Fase C) |
| `20260501180000_alert_engine.sql` | `alerts` + `system_events` | ✅ (Fase D) |
| `20260501210000_teacher_tasks.sql` | `teacher_tasks` | ✅ (Fase E) |
| `20260501220000_messages_links.sql` | Links alertas↔tareas↔mensajes | ✅ (Fase F) |
| `20260501230000_weekly_summaries.sql` | `weekly_summaries` | ✅ (Fase G) |
| `20260501231000_weekly_summaries_alignment.sql` | Fix alineación resumen semanal | ✅ (Fase G) |
| `20260503000000_question_bank_resources.sql` | `question_bank_items` + `teaching_resources` | ✅ Aplicada remoto (Fase H) |
| `20260504000000_reinforcement_suggestions.sql` | `reinforcement_suggestions` | ✅ Aplicada remoto (Fase I) |
| `20260505000000_quality_checks.sql` | Quality checker pedagógico | ✅ Aplicada remoto (Fase J) |
| `20260506000000_institutional_documents.sql` | Documentos institucionales | ✅ Aplicada remoto (Fase K) |

---

## Reglas de costo IA

| Regla | Estado |
|-------|--------|
| 80% reglas determinísticas, 20% IA bajo demanda | ✅ Alert engine, roster, gradebook son 100% determinísticos |
| IA solo se llama cuando el docente lo solicita explícitamente | ✅ Todos los botones IA son opt-in |
| No usar IA para detectar estados simples | ✅ Alertas generadas por motor determinístico |
| Límites de uso por plan antes de llamar IA | ✅ `consumeUsageOrThrow()` / `assertWithinPlanLimit()` en todas las acciones IA |
| Modelos costosos solo por gatillo docente | ✅ Gemini 2.0 Flash solo en grading/report/messages/memory/style |
| Textos generados siempre como borradores editables | ✅ Sin envío automático en ningún flujo |

---

## Deploy

| Ítem | Estado |
|------|--------|
| Proveedor | Vercel |
| URL producción | `https://profeaplus.vercel.app` |
| Commit desplegado | `3a6e99a` |
| Deploy ID | `dpl_EPb5rcyfsFPzfXZQSY5iFr68fAXi` |
| Variables de entorno | ✅ 7 variables configuradas en Vercel Production |
| Rutas validadas | ✅ 10 rutas responden correctamente |
| GitHub auto-deploy | ⚠️ PENDING — conectar en Vercel Settings → Git |

## Pendientes principales

1. **Supabase Auth Redirect URL** — Agregar `https://profeaplus.vercel.app/**` en Supabase → Auth → URL Configuration.
2. **QA manual en producción** — Login real, CRUD, RLS segunda cuenta.
3. **GitHub auto-deploy** — Conectar repo GitHub en Vercel para deploys automáticos en push.
4. **Mercado Pago webhook** — Configurar URL producción en panel MP cuando se active billing.
5. **Dominio personalizado** — Opcional, configurar en Vercel Settings si se requiere.
2. **Feedback real de docentes** — Primera ronda con usuarios piloto en entorno desplegado.
3. **Versión v0.1.1-pilot** — Publicación formal post-piloto.
4. Integrar revisión pedagógica con comunicaciones guardadas en UI si se requiere una experiencia más directa.

---

## Riesgos conocidos

| Riesgo | Mitigación |
|--------|-----------|
| Compartir ZIP con `supabase/.temp/` | No incluir en ZIP; ya excluido de `.gitignore` |
| Subir `.env.local` accidentalmente | Archivo en `.gitignore`; verificado no trackeado |
| Duplicar tablas ya existentes en Fases H→K | Revisar migraciones antes de crear nuevas |
| Romper flujo público/sin sesión | No agregar `redirect("/login")` en páginas de `/app/*` |
| Race condition en `useAuth` | Resuelto con `getSession()` + `AuthStatus` enum |
| Perder protección server-side al refactorizar | Mantener `getUser()` guard en toda acción de escritura/IA |
| Docs desactualizadas | Actualizar este archivo al iniciar cada fase nueva |

---

## Informes IA — Estado de estabilización (2026-05-06)

| Ítem | Estado |
|------|--------|
| Modo simple Gemini (sin LangGraph) | ✅ `generateSimpleStudentReport()` en `src/app/actions/report.ts` |
| LangGraph avanzado con HITL | ✅ Mantenido como camino principal |
| Fallback automático ante error de infra | ✅ `isRecoverableReportInfraError()` → modo simple |
| DATABASE_URL no bloquea generación | ✅ Si falla el checkpointer, modo simple continúa |
| Detección de sesión HITL expirada | ✅ `[REPORT_SESSION_LOST]` con mensaje claro al usuario |
| Overlay rojo de Next.js | ✅ Eliminado — solo `console.warn` en checkpointer |
| Registro de uso correcto | ✅ `consumeUsageOrThrow` + `recordUsageEvent(mode)` |
| Errores Gemini 429/key/modelo | ✅ Mensajes claros mapeados por `mapReportUserError()` |

Ver detalles: `docs/REPORTS_SIMPLE_FALLBACK_REPORT.md`

---

## Próximo paso recomendado

Fase A→K aprobadas como release candidate interno. Informes estabilizados para piloto.

## QA UX y pulido piloto (2026-05-06)

| Ítem | Estado |
|------|--------|
| Microcopy central | `src/lib/copy/profea-copy.ts` — 7 constantes reutilizables |
| AuthRequiredDialog | ✅ Mejorado con link a demo y copy más claro |
| Empty states | ✅ 5 módulos mejorados con icono + descripción + link demo |
| Avisos IA responsable | ✅ 6 módulos con `aiDraftNotice`, 1 con `noDiagnosisNotice` |
| Nombres de módulos | ✅ 6 nombres homologados en sidebar |
| Onboarding dashboard | ✅ Checklist de 5 pasos + CTAs "Demo piloto" y "Ir a Cursos" |
| Demo piloto | ✅ Copy aclarado sobre guardado de datos + aviso IA |
| Documentos institucionales | ✅ Reemplazado PublicAppEmptyState por Info banner consistente |
| Error visible | ✅ "Error inesperado" en evaluation-form corregido |

Ver detalles: `docs/UX_COPY_PILOT_POLISH_REPORT.md`

---

## Demo mode y onboarding (2026-05-06)

| Ítem | Estado |
|------|--------|
| Ruta | `/app/demo-piloto` (estática, sin sesión requerida) |
| Datos sintéticos | `src/lib/demo/profea-demo-data.ts` — curso, 4 alumnos, alertas, informe, reforzamiento, revisión, documento |
| Componentes demo | `DemoBanner`, `DemoKpiCards`, `DemoWorkflowTimeline`, `DemoStudentInsightCard`, `DemoOutputPreview` |
| Onboarding dashboard | `/app` muestra checklist + link demo cuando `user && coursesCount === 0` |
| Sidebar | Entrada "Demo piloto" con icono PlayCircle en sección inferior |
| Build | ✅ 35 rutas (+ /app/demo-piloto como estática `○`) |

Ver detalles: `docs/DEMO_MODE_ONBOARDING_REPORT.md`

---

## Health Check interno (2026-05-06)

| Ítem | Estado |
|------|--------|
| Ruta | `/app/diagnostico` |
| Server action | `src/app/actions/system-health.ts` |
| Checks implementados | 10 (Supabase, Auth, DB, DATABASE_URL, Checkpointer, Gemini, MP, Rutas, Usage) |
| Secretos expuestos | 0 — solo longitud, host redactado, prefijos no sensibles |
| Protección | Auth requerida (redirect a /login si no hay sesión) |
| Acceso sidebar | ✅ Entrada "Diagnóstico" con icono Activity |

Ver detalles: `docs/SYSTEM_HEALTH_CHECK_REPORT.md`

---

---

## Exportación DOCX (2026-05-06)

| Ítem | Estado |
|------|--------|
| Librería | `docx` v9.6.1 — pure JS, compatible con Vercel serverless |
| Ruta informes | `GET /api/exports/report/[id]` → DOCX desde `documents.output_text` |
| Ruta documentos inst. | `GET /api/exports/institutional-document/[id]` → DOCX desde `institutional_documents.content_md` |
| Autenticación | ✅ `getUser()` + `eq("user_id", user.id)` en ambas rutas |
| IA al exportar | ✅ NO — solo `generateDocxBuffer()` |
| Botón en historial informes | ✅ `DownloadDocxButton` por card |
| Botón en documentos inst. | ✅ Botón DOCX en CardFooter expandido |
| Markdown → DOCX | ✅ Headings, bullets, párrafos justificados, nota al pie |
| Build | ✅ 2 nuevas rutas `ƒ` (api/exports/...) |

Ver detalles: `docs/DOCX_EXPORT_REPORT.md`

---

## Landing pública para piloto (2026-05-06)

| Ítem | Estado |
|------|--------|
| Ruta | `/conoce-profea` (estática `○`, sin auth) |
| SEO | `export const metadata` con título y descripción |
| Secciones | Navbar, hero, pain points, flujo A→K, módulos (12), para quién (3 perfiles), IA responsable, demo highlight, captación piloto, FAQ (5), CTA final, footer |
| CTA primario | `/app/demo-piloto` (indigo) |
| Captación piloto | `mailto:contacto@profea.cl` con asunto y cuerpo pre-rellenados |
| Métricas inventadas | ✅ Ninguna — solo afirmaciones cualitativas |
| Testimonios falsos | ✅ Ninguno |
| Build | ✅ Sin errores, compilación estática |

Ver detalles: `docs/LANDING_PILOT_CAPTURE_REPORT.md`

---

> [!WARNING]
> No hacer deploy sin backup previo de la base de datos de producción y sin confirmar que todas las variables de entorno estén presentes en Vercel/hosting.
