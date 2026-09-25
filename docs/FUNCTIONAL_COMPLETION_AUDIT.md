# PROFEA A+ — Auditoría de completitud funcional y UX

**Fecha:** 2026-05-08  
**Auditor:** PROMPT 9 — QA Lead senior  
**Rama:** `main` · Commit: `de29b1c`  
**Build:** ✅ · Lint:** ✅ · TypeScript:** ✅

---

## 1. Resumen ejecutivo

| Ítem | Valor |
|------|-------|
| Veredicto | **Casi listo: requiere corregir P0** |
| Secciones auditadas | 26 |
| Funcionales (100%) | 16 |
| Parciales | 3 |
| Próximamente (placeholders) | 7 |
| Incompletas | 0 |
| Riesgos críticos | 1 (billing con datos falsos) |
| Recomendación general | Corregir billing mock data (P0) y nombres inconsistentes (P0/P1) antes de demo comercial |

**Veredicto detallado:** La plataforma es funcional en todas las áreas pedagógicas core. El único bloqueante real para un demo comercial es la página de Billing que muestra un plan y uso hardcodeados (mock). El resto son mejoras de pulido UX y páginas admin planificadas para v0.2.0.

---

## 2. Inventario de módulos

| Grupo | Sección visible (sidebar) | Ruta | Página existe | Server action | UI real | Estado | Qué falta |
|-------|--------------------------|------|:-------------:|:-------------:|:-------:|--------|-----------|
| — | Inicio | `/app` | ✅ | ✅ (5 queries reales) | ✅ | ✅ Funcional | — |
| Cursos y estudiantes | Mis cursos | `/app/cursos` | ✅ | ✅ getCourses, createCourse, deleteCourse | ✅ | ⚠️ Parcial | Sin botón Editar curso en UI |
| Cursos y estudiantes | Estudiantes | `/app/estudiantes` | ✅ | ✅ (vía cursos) | ✅ | ✅ Funcional | — |
| Evaluaciones | Crear evaluaciones | `/app/evaluaciones` | ✅ | ✅ createEvaluation, getEvaluations | ✅ | ✅ Funcional | — |
| Evaluaciones | Corregir con IA | `/app/evaluar` | ✅ | ✅ grading, rubrics | ✅ | ✅ Funcional | — |
| Evaluaciones | Notas y resultados | `/app/evaluaciones` | ✅ (misma ruta) | ✅ gradebook | ✅ | ✅ Funcional | Mismo href que "Crear evaluaciones" — intencional por diseño |
| Evaluaciones | Banco de preguntas | `/app/banco-preguntas` | ✅ | ✅ question-bank | ✅ | ✅ Funcional | — |
| Seguimiento | Alertas | `/app/alertas` | ✅ | ✅ alerts | ✅ | ✅ Funcional | — |
| Seguimiento | Tareas pendientes | `/app/pendientes` | ✅ | ✅ tasks | ✅ | ✅ Funcional | — |
| Seguimiento | Apoyo a estudiantes | `/app/reforzamiento` | ✅ | ✅ reinforcement | ✅ | ✅ Funcional | — |
| Seguimiento | Resumen semanal | `/app/resumen-semanal` | ✅ | ✅ weekly-summary | ✅ | ✅ Funcional | — |
| Materiales | Recursos pedagógicos | `/app/recursos` | ✅ | ✅ resources (CRUD + IA) | ✅ | ✅ Funcional | — |
| Materiales | Documentos escolares | `/app/documentos-institucionales` | ✅ | ✅ institutional-documents (IA + export DOCX) | ✅ | ✅ Funcional | — |
| Comunicaciones | Mensajes a apoderados | `/app/comunicaciones` | ✅ | ✅ messages (IA + historial) | ✅ | ✅ Funcional | — |
| Comunicaciones | Informes de estudiantes | `/app/informes` | ✅ | ✅ report (LangGraph + fallback) | ✅ | ✅ Funcional | DATABASE_URL verificado PROMPT 11.8 — Transaction Pooler OK |
| Comunicaciones | Revisor pedagógico | `/app/revision-pedagogica` | ✅ | ✅ quality-checks | ✅ | ✅ Funcional | — |
| Configuración | Mi estilo de redacción | `/app/estilo` | ✅ | ✅ style (IA) | ✅ | ✅ Funcional | — |
| Configuración | Plan y facturación | `/app/billing` | ✅ | ✅ /api/payments (MP) | ✅ Real | ✅ Funcional | Datos reales de DB — verificado PROMPT 11.7 |
| Administración | Piloto docente | `/app/admin/piloto-docente` | ✅ | — | 🕓 | 🕓 Próximamente | Sin contenido real |
| Administración | Diagnóstico del sistema | `/app/admin/diagnostico` | ✅ | — | 🕓 | 🕓 Próximamente | Sin contenido real |
| Administración | Cuentas piloto | `/app/admin/cuentas-piloto` | ✅ | — | 🕓 | 🕓 Próximamente | Sin contenido real |
| Administración | Feedback de docentes | `/app/admin/feedback` | ✅ | — | 🕓 | 🕓 Próximamente | Sin contenido real |
| Administración | Logs y errores | `/app/admin/logs` | ✅ | — | 🕓 | 🕓 Próximamente | Sin contenido real |
| Administración | Migraciones | `/app/admin/migraciones` | ✅ | — | 🕓 | 🕓 Próximamente | Sin contenido real |
| Administración | Checklist deploy | `/app/admin/checklist-deploy` | ✅ | — | 🕓 | 🕓 Próximamente | Sin contenido real |
| Administración | Configuración interna | `/app/admin/configuracion` | ✅ | — | ⚠️ Parcial | ⚠️ Parcial | Tiene documentación admin access; falta el resto |

---

## 3. Hallazgos "Próximamente" / placeholders

| Archivo | Línea | Hallazgo | Impacto | Acción recomendada |
|---------|------:|---------|---------|-------------------|
| `src/app/app/billing/page.tsx` | — | ~~`mockCurrentPlan`, `mockUsage` hardcodeados~~ — **RESUELTO** en commit previo | Resuelto — usa `profiles.plan` y `getMonthlyUsage()` reales (PROMPT 11.7) | — |
| `src/app/app/admin/piloto-docente/page.tsx` | 17 | "Módulo interno — disponible próximamente." | Bajo (admin-only) | Implementar en v0.2.0 |
| `src/app/app/admin/diagnostico/page.tsx` | 18 | "Módulo interno — disponible próximamente." | Bajo (admin-only) | Implementar en v0.2.0 |
| `src/app/app/admin/cuentas-piloto/page.tsx` | 17 | "Módulo interno — disponible próximamente." | Bajo (admin-only) | Implementar en v0.2.0 |
| `src/app/app/admin/feedback/page.tsx` | 17 | "Módulo interno — disponible próximamente." | Bajo (admin-only) | Implementar en v0.2.0 |
| `src/app/app/admin/logs/page.tsx` | 17 | "Módulo interno — disponible próximamente." | Bajo (admin-only) | Implementar en v0.2.0 |
| `src/app/app/admin/migraciones/page.tsx` | 17 | "Módulo interno — disponible próximamente." | Bajo (admin-only) | Implementar en v0.2.0 |
| `src/app/app/admin/checklist-deploy/page.tsx` | 17 | "Módulo interno — disponible próximamente." | Bajo (admin-only) | Implementar en v0.2.0 |
| `src/app/app/admin/configuracion/page.tsx` | 79 | "El resto de la configuración interna estará disponible próximamente." | Bajo (admin-only) | Ampliar en v0.2.0 |

---

## 4. Botones y acciones incompletas

| Módulo | Acción | Archivo | ¿Hace algo real? | Server action | Estado | Qué falta |
|--------|--------|---------|:----------------:|:-------------:|--------|-----------|
| Billing | Ver plan real | `billing/page.tsx` | ✅ | `profiles.plan` — Server Component real | ✅ Funcional | Resuelto — PROMPT 11.7 |
| Billing | Ver uso real | `billing/page.tsx` | ✅ | `getMonthlyUsage(user.id)` | ✅ Funcional | Resuelto — PROMPT 11.7 |
| Billing | Botón "Mejorar a Pro" | `billing/page.tsx` | ✅ | `/api/payments/checkout` | ✅ Funcional | — |
| Billing | Botón "Mejorar a Premium" | `billing/page.tsx` | ✅ | `/api/payments/checkout` | ✅ Funcional | — |
| Cursos | Editar nombre de curso | `cursos/page.tsx` | ❌ | No existe `updateCourse` | ❌ Faltante | Crear action + modal de edición |
| Estudiantes | Editar nombre de estudiante | `cursos/[id]/page.tsx` | ❌ | No existe `updateStudent` | ❌ Faltante | Crear action + formulario de edición |
| Cursos | Eliminar curso | `cursos/page.tsx` | ❌ UI (acción ✅) | `deleteCourse` existe | ⚠️ Parcial | Agregar botón de eliminación en la lista de cursos |
| Estudiantes | Eliminar estudiante | `cursos/[id]/page.tsx` | ❌ UI (acción ✅) | `deleteStudent` existe | ⚠️ Parcial | Agregar botón de eliminación en la tabla de alumnos |
| Recursos | Eliminar recurso | `recursos` page | Pendiente verificar | `deleteTeachingResource` existe | Verificar UI | — |
| Informes | LangGraph con DATABASE_URL | `informes` page | ⚠️ Riesgo | Fallback simple activo | ⚠️ Riesgo operativo | DATABASE_URL con conexión directa puede causar timeout; fallback mitiga |

---

## 5. Auditoría IA

| Acción IA | Archivo | Modelo | Usa límite (`consumeUsage`/`assertPlanLimit`) | Registra `recordUsageEvent` | Guarda resultado | Maneja errores | Estado |
|-----------|---------|--------|:---:|:---:|:---:|:---:|--------|
| `generateStyleProfile` | `style.ts` | gemini-2.5-flash | ✅ `assertWithinPlanLimit` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateMessage` | `messages.ts` | gemini-2.5-flash | ✅ `assertWithinPlanLimit` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateMessageFromTask` | `messages.ts` | gemini-2.5-flash | ✅ `assertWithinPlanLimit` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateMessageFromAlert` | `messages.ts` | gemini-2.5-flash | ✅ `assertWithinPlanLimit` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateReport` | `report.ts` | gemini-2.5-flash + LangGraph | ✅ `consumeUsageOrThrow` | ✅ | ✅ BD | ✅ + fallback | ✅ Completo |
| `generateTeachingResource` | `resources.ts` | gemini-2.5-flash | ✅ `consumeUsageOrThrow` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateQuestionBankItems` | `question-bank.ts` | gemini-2.5-flash | ✅ `consumeUsageOrThrow` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateReinforcementSuggestion` | `reinforcement.ts` | gemini-2.5-flash | ✅ `consumeUsageOrThrow` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateWeeklySummary` | `weekly-summary.ts` | gemini-2.5-flash | ✅ `consumeUsageOrThrow` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `runQualityCheck` | `quality-checks.ts` | gemini-2.5-flash | ✅ `consumeUsageOrThrow` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateGrading` | `grading.ts` | gemini-2.5-flash | ✅ `assertWithinPlanLimit` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateMemory` | `memory.ts` | gemini-2.5-flash | ✅ `assertWithinPlanLimit` | ✅ | ✅ BD | ✅ | ✅ Completo |
| `generateInstitutionalDocument` | `institutional-documents.ts` | gemini-2.5-flash | ✅ `consumeUsageOrThrow` | ✅ | ✅ BD | ✅ | ✅ Completo |

**Resultado IA: 13/13 acciones IA completas.** Sin IA en carga de página. Sin llamadas sin límite.

---

## 6. Auditoría Supabase/RLS

| Tabla | Migración | RLS | Políticas owner-only | Usada en UI | Estado |
|-------|-----------|:---:|:--------------------:|:-----------:|--------|
| `profiles` | `20260307000000_init.sql` | ✅ | SELECT + UPDATE propios | ✅ Dashboard, billing | ✅ |
| `courses` | `20260307000000_init.sql` | ✅ | ALL owner (`user_id`) | ✅ | ✅ |
| `students` | `20260307000000_init.sql` | ✅ | ALL owner (`user_id`) | ✅ | ✅ |
| `usage_events` | `20260307000000_init.sql` | ✅ | SELECT propios | ✅ | ✅ |
| `subscriptions` | `20260307000000_init.sql` | ✅ | SELECT propios | ⚠️ Schema Stripe heredado | ⚠️ Webhook actualiza `profiles.plan` directamente — tabla `subscriptions` sin uso activo en MP |
| `documents` (informes) | `20260307000002_documents.sql` | ✅ | Owner | ✅ | ✅ |
| `style_profiles` | `20260307000001_style_profiles.sql` | ✅ | Owner | ✅ | ✅ |
| `rubrics`, `assessments` | `20260307000003_rubrics_assessments.sql` | ✅ | Owner | ✅ | ✅ |
| `evaluations`, `evaluation_students`, `submissions`, `gradebook` | `20260501*` | ✅ | Owner | ✅ | ✅ |
| `alerts`, `teacher_tasks` | `20260501180000`, `20260501210000` | ✅ | Owner | ✅ | ✅ |
| `messages`, `message_links` | `20260501220000`, `20260307000006` | ✅ | Owner | ✅ | ✅ |
| `weekly_summaries` | `20260501230000` | ✅ | Owner | ✅ | ✅ |
| `question_bank_items`, `teaching_resources` | `20260503000000` | ✅ | Owner | ✅ | ✅ |
| `reinforcement_suggestions` | `20260504000000` | ✅ | Owner | ✅ | ✅ |
| `quality_checks` | `20260505000000` | ✅ | Owner | ✅ | ✅ |
| `institutional_documents` | `20260506000000` | ✅ | Owner | ✅ | ✅ |
| `admin_users` | `20260507000000` | ✅ | Admin-only (SECURITY DEFINER) | ✅ sidebar | ✅ |
| `user_navigation_preferences` | `20260507130000` | ✅ | SELECT/INSERT/UPDATE/DELETE propios | ✅ sidebar | ✅ |

**Seguridad admin:**
- `AdminLayout` llama `requireAdmin()` en server-side antes de renderizar ✅
- Cada página admin llama `requireAdmin()` individualmente ✅
- El sidebar solo oculta visualmente (no es la capa de seguridad real) ✅
- `ADMIN_EMAIL_ALLOWLIST` solo en `src/lib/admin-access.ts` (server-only) ✅
- `former-admin@example.test` insertado como `superadmin` en tabla `admin_users` ✅

---

## 7. Inconsistencias de nombres sidebar ↔ páginas

| Sidebar | H1 en página | Ruta | Impacto |
|---------|-------------|------|---------|
| "Mis cursos" | "Cursos y Alumnos" | `/app/cursos` | **Medio** — el docente ve una etiqueta en el menú y otra al entrar |
| "Apoyo a estudiantes" | "Reforzamiento" | `/app/reforzamiento` | **Medio** — "Reforzamiento" es jerga técnica; "Apoyo" es el lenguaje docente |
| "Corregir con IA" | "Evaluación Asistida" | `/app/evaluar` | Bajo — ambos son claros |
| "Notas y resultados" | — (misma pág. que "Crear evaluaciones") | `/app/evaluaciones` | **Medio** — el usuario llega esperando ver notas y ve el formulario de creación primero |
| "Documentos escolares" | "Documentos Institucionales" | `/app/documentos-institucionales` | Bajo — ambos transmiten la idea |

---

## 8. UX/UI docente

| Módulo | Problema UX | Impacto docente | Mejora recomendada | Prioridad |
|--------|------------|-----------------|-------------------|-----------|
| Billing | Plan y uso son falsos (mock) | **Crítico** — el docente no sabe en qué plan está ni cuánto ha usado | Convertir a Server Component, leer `profiles.plan` y `getMonthlyUsage()` | P0 |
| Mis cursos | H1 dice "Cursos y Alumnos" — menú dice "Mis cursos" | Confusión leve | Cambiar H1 a "Mis cursos" para consistencia | P0 |
| Apoyo a estudiantes | H1 dice "Reforzamiento" — lenguaje técnico | Barrera de comprensión para docentes | Cambiar H1 a "Apoyo a estudiantes" | P0 |
| Mis cursos | No hay botón "Editar" ni "Eliminar" en la lista de cursos | El docente no puede corregir un error tipográfico en el nombre del curso | Agregar menú contextual (tres puntos) con Editar/Eliminar | P1 |
| Detalle de curso | No hay botón "Editar" ni "Eliminar" para estudiantes | El docente no puede corregir el nombre de un alumno | Agregar acciones inline (lápiz/papelera) en la tabla | P1 |
| Evaluaciones | "Notas y resultados" en menú lleva a la misma página que "Crear evaluaciones" | Desorientación — el docente espera ver notas al llegar | Agregar scroll o tab automático a la sección de gradebook al llegar desde "Notas y resultados" | P1 |
| Dashboard | Onboarding de 5 pasos queda como tarjetas "completadas" que se acumulan | Para docentes avanzados, el checklist es ruido | Colapsar automáticamente cuando todos los pasos están completos | P2 |
| Sidebar (colapsable) | Los usuarios no saben que los grupos son clicables sin intentar | Funcionalidad oculta | Agregar tooltip o animación de pulso al primer render | P2 |
| Billing | Botón "Mejorar a Pro" está disponible aunque el docente ya sea Pro | No aplica en producción porque la lógica usa mock | Se resuelve automáticamente al conectar plan real | P0 (parte del fix billing) |
| Admin (7 módulos) | 7 de 8 páginas admin muestran "próximamente" | No afecta docentes (admin-only) | Implementar gradualmente en v0.2.0 según prioridad operacional | P2 |
| Informes | Si DATABASE_URL no es Transaction Pooler, el checkpointer LangGraph puede fallar | Riesgo de timeout en producción | Asegurar que `DATABASE_URL` use el Transaction Pooler en Vercel | P1 |

---

## 9. Backlog para dejar todo 100% funcional

### P0 — Bloqueante antes de demo comercial

- [ ] **Billing: conectar plan y uso reales** — Convertir `billing/page.tsx` a Server Component. Leer `profiles.plan` y `getMonthlyUsage(user.id)` desde servidor. Eliminar `mockCurrentPlan` y `mockUsage`. (Estimado: 1 sesión)
- [ ] **Consistencia de nombres: Mis cursos** — Cambiar H1 de `/app/cursos` de "Cursos y Alumnos" a "Mis cursos". (Estimado: 5 min)
- [ ] **Consistencia de nombres: Apoyo a estudiantes** — Cambiar H1 de `/app/reforzamiento` de "Reforzamiento" a "Apoyo a estudiantes". (Estimado: 5 min)

### P1 — Importante antes de demo comercial masivo

- [ ] **Editar y eliminar cursos** — Crear `updateCourse()` server action. Agregar botón de edición (modal o inline). Confirmar eliminación. (Estimado: 1 sesión)
- [ ] **Editar y eliminar estudiantes** — Crear `updateStudent()` server action. Agregar acciones inline en tabla. (Estimado: 1 sesión)
- [ ] **Notas y resultados: navegación mejorada** — Al llegar desde menú "Notas y resultados", hacer scroll o activar tab al gradebook automáticamente vía `searchParam`. (Estimado: media sesión)
- [ ] **DATABASE_URL Transaction Pooler** — Verificar en Vercel que `DATABASE_URL` usa el pooler de Supabase (`?pgbouncer=true`). Sin eso, informes con LangGraph pueden fallar. (Estimado: configuración manual)
- [ ] **Supabase Redirect URLs** — Confirmar que `https://profeaplus.vercel.app/**` está en Auth → URL Configuration. Afecta reset de contraseña. (Estimado: configuración manual)

### P2 — Mejora posterior (v0.2.0)

- [ ] Implementar módulos admin: Piloto docente, Diagnóstico, Cuentas piloto, Feedback, Logs, Migraciones, Checklist deploy
- [ ] Colapsar onboarding dashboard cuando todos los pasos están completos
- [ ] Tooltip o pulso animado en headers colapsables del sidebar al primer uso
- [ ] Paginación en `/app/estudiantes` para > 100 alumnos
- [ ] Mensaje de advertencia antes de eliminar curso (puede tener alumnos con historial)
- [ ] Exportar PDF desde informes vía window.print() con fallback a DOCX

---

## 10. Prompts recomendados siguientes

- **Prompt 9.1:** `fix: connect real plan and usage data in billing page` — Corregir billing con datos reales de BD y eliminar mock. Incluye convertir a Server Component.
- **Prompt 9.2:** `fix: align page H1 titles with sidebar navigation labels` — Corregir inconsistencias de nombres entre sidebar y H1 de páginas (Mis cursos, Apoyo a estudiantes).
- **Prompt 9.3:** `feat: add edit/delete for courses and students` — Crear acciones y UI para editar y eliminar cursos y alumnos (flujos con confirmación).
- **Prompt 9.4:** `feat: implement gradebook navigation anchor from sidebar` — Cuando el usuario llega a evaluaciones desde "Notas y resultados", mostrar el gradebook primero.
- **Prompt 9.5 (admin):** `feat: implement admin dashboard modules` — Implementar módulos admin con datos reales del piloto.

---

## 11. Veredicto final

> **Casi listo: requiere corregir P0**

---

## 12. Post-audit — Fixes aplicados (PROMPT 9.1)

**Commit:** pendiente  
**Fecha:** 2026-05-07

### P0 resueltos

| Issue | Resolución |
|-------|-----------|
| Billing mock data (`mockCurrentPlan`, `mockUsage`) | ✅ Eliminados. Página convertida a Server Component con datos reales de `profiles.plan` y `usage_events`. |
| H1 "Cursos y Alumnos" ≠ sidebar "Mis cursos" | ✅ H1 corregido a "Mis cursos". |
| H1 "Reforzamiento" ≠ sidebar "Apoyo a estudiantes" | ✅ H1 corregido a "Apoyo a estudiantes". |

### Nuevos archivos

- `src/components/billing/upgrade-plan-button.tsx` — Client Component para botón upgrade con `AuthRequiredDialog` y toast feedback.

### Validaciones post-fix

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 44 páginas, `/app/billing` como `ƒ` (dynamic) |

### Estado actualizado

| Ítem | Antes PROMPT 9.1 | Después PROMPT 9.1 |
|------|-----------------|-------------------|
| Billing datos reales | ❌ Mock hardcoded | ✅ Real por usuario |
| H1 consistencia | ❌ 2 inconsistencias | ✅ Todas alineadas |
| Riesgos críticos | 1 (billing mock) | 0 |

> **Veredicto actualizado:** ✅ Listo para demo comercial. Todos los P0 resueltos. Los P1/P2 restantes son mejoras de pulido (edit/delete, admin dashboards) planificadas para v0.2.0.

PROFEA A+ tiene todas las funcionalidades pedagógicas core implementadas correctamente con IA, RLS y persistencia real. La única pieza que falla visiblemente para un docente o potencial cliente en demo es la página de facturación que muestra datos inventados. Corregir los 3 ítems P0 (billing + 2 nombres) toma menos de 2 horas de trabajo y deja la plataforma lista para cualquier demo o piloto real.

---

## 13. Corrección PROMPT 9.2 — Cursos y estudiantes

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-08

- **Cursos:** edición (`updateCourse`) y eliminación segura (`deleteCourse` con `getCourseDeletionImpact`). Bloqueado si hay alumnos, evaluaciones o informes asociados.
- **Estudiantes:** edición (`updateStudent`) y eliminación segura (`deleteStudent` con `getStudentDeletionImpact`). Bloqueado si hay evaluaciones o informes.
- **`/app/estudiantes`:** revisado — estado vacío mejorado, acciones inline de editar/eliminar/ver perfil por alumno.
- **Eliminaciones bloquean** cuando existen dependencias críticas. Mensaje claro al docente sin SQL crudo.
- **Owner check doble** en todas las acciones de mutación (`.eq("user_id", user.id)` + RLS).
- **4 componentes nuevos:** `EditCourseModal`, `DeleteCourseButton`, `EditStudentModal`, `DeleteStudentButton`.

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ |
| `npx tsc --noEmit` | ✅ |
| `npm run build` | ✅ 44 páginas |

---

## 14. Corrección PROMPT 9.4 — Notas y resultados

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-08

- Nueva ruta `/app/evaluaciones/resultados` — Server Component con datos reales.
- "Notas y resultados" en el sidebar ahora apunta a esa ruta (antes duplicaba `/app/evaluaciones`).
- "Crear evaluaciones" usa `exact: true` — no se activa en subrutas como `/resultados`.
- Vista global con 4 tarjetas de resumen: evaluaciones totales / por corregir / entregas pendientes / ausencias.
- Lista de evaluaciones con avance de corrección, promedios y link directo al gradebook.
- Estado vacío con CTA "Crear evaluación".
- `getEvaluationResultsOverview()` añadida a `src/app/actions/gradebook.ts`.

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ |
| `npx tsc --noEmit` | ✅ |
| `npm run build` | ✅ 45 páginas |

---

## 15. Corrección PROMPT 9.5 — Teacher UX Polish

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-08

Auditoría completa de todas las rutas docentes y admin. Issues encontrados y corregidos:

### H1 / tamaño heading

| Página | Antes | Después |
|--------|-------|---------|
| `/app/alertas` | `text-2xl`, ícono `w-6` | `text-3xl`, ícono `w-8` |
| `/app/pendientes` | "Pendientes" `text-2xl w-6` | "Tareas pendientes" `text-3xl w-8` |
| `/app/resumen-semanal` | "Resumen Semanal" | "Resumen semanal" |
| `/app/revision-pedagogica` | "Revisión pedagógica" | "Revisor pedagógico" |
| `/app/evaluar` | "Evaluación Asistida" sin ícono | "Corregir con IA" con `CheckSquare w-8` |
| `/app/estilo` | "Mi Estilo de Redacción" sin ícono | "Mi estilo de redacción" con `PenTool w-8` |

### Admin — textos "próximamente" → mensajes profesionales

7 páginas admin actualizadas de `"Módulo interno — disponible próximamente."` a mensajes descriptivos del propósito técnico de cada panel (ver `docs/PROMPT_9_5_TEACHER_UX_POLISH_REPORT.md`).

### Hallazgos sin cambios necesarios
- No hay `href="#"` muertos
- No hay "próximamente" en páginas docentes
- Banners demo para usuarios no autenticados: presentes en todas las rutas
- Empty states con CTA: presentes en todas las rutas relevantes

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ |
| `npx tsc --noEmit` | ✅ |
| `npm run build` | ✅ 45 páginas |

> **Veredicto actualizado post 9.5:** ✅ UX docente lista para demo/piloto. Todos los H1 alineados con sidebar. Consistencia visual completa. Admin sin textos genéricos confusos.

---

## 16. PROMPT 10 — QA final demo/piloto

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-08

### Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

### Rutas docentes auditadas

24/24 rutas en HTTP 200. Todas las rutas admin retornan 404 para usuarios no autorizados gracias a `requireAdmin()` → `notFound()` en `AdminLayout` y en cada page individual.

### Seguridad

| Check | Resultado |
|-------|-----------|
| `.env.local` trackeado | ❌ No ✅ |
| `supabase/.temp/` trackeado | ❌ No ✅ |
| `postgresql://` hardcodeado | Solo en string de recommendation en `system-health.ts` — no es valor real ✅ |
| API keys (sk-, AIza) | ❌ Ninguna ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` hardcodeada | ❌ Solo via `process.env` ✅ |
| `GEMINI_API_KEY` hardcodeada | ❌ Solo en mensajes de error de diagnóstico ✅ |
| `MERCADO_PAGO_ACCESS_TOKEN` hardcodeada | ❌ Solo via `process.env` ✅ |

### Hallazgos de auditoría

**Sin issues críticos.** Hallazgos menores documentados:

1. **Warning `middleware→proxy`** — Warning conocido de Next.js 16. No afecta funcionalidad ni seguridad.
2. **`/app/diagnostico`** — ~~Ruta accesible a cualquier usuario autenticado (no admin-only).~~ ✅ **Corregido en PROMPT 10.1** — protegida con `requireAdmin()` → `notFound()`.
3. **`/app/admin/configuracion` último párrafo** — "El resto de la configuración interna estará disponible próximamente." Único "próximamente" restante — en página admin con contenido real extenso, aceptable.

### Riesgos documentados

| Riesgo | Severidad | Mitigación |
|--------|-----------|-----------|
| `DATABASE_URL` Transaction Pooler en Vercel | Medio | Fallback a informe simple activo. Verificar antes de demo. |
| MercadoPago checkout sin probar en producción | Medio | No mostrar flujo de pago en demo. Mostrar solo estado del plan. |
| Gemini API rate limits en demo intensiva | Bajo | Espaciar generaciones. Billing activo en Google AI Studio. |
| Supabase Auth redirect URLs | Bajo | Verificar `https://profeaplus.vercel.app/**` en Auth config. |

### Documentación generada

- `docs/DEMO_PILOT_FINAL_CHECKLIST.md` — Checklist completo con guion de demo de 10 minutos, riesgos y qué no mostrar.

> **Veredicto final:** ✅ PROFEA A+ aprobada para demo/piloto docente. Sin secretos expuestos. Sin errores de compilación. 24 rutas docentes operativas. Flujo completo funcional de punta a punta.

---

## 17. PROMPT 10.1 — Protección admin de /app/diagnostico

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-08

### Cambio aplicado

| Archivo | Antes | Después |
|---------|-------|---------|
| `src/app/app/diagnostico/page.tsx` | `getUser()` + `redirect("/login")` — accesible a cualquier usuario autenticado | `requireAdmin()` → `notFound()` — solo admin |

**Diff neto:** 2 inserciones, 10 eliminaciones. Se removió la dependencia de `createClient` y `redirect`; se importó `requireAdmin` de `@/lib/admin-access`.

### Comportamiento resultante

| Caso | Antes | Después |
|------|-------|---------|
| Sin sesión | Redirect a `/login` | 404 (`notFound()`) |
| Con sesión, no admin | 200 — acceso completo | 404 (`notFound()`) |
| Con sesión, admin | 200 — acceso completo | 200 — acceso completo |

### Validaciones

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 18. PROMPT 11.1 — Alineación final UX/H1 rutas docentes

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### H1 corregidos

| Ruta | Antes | Después |
|------|-------|---------|
| `/app/billing` | "Suscripción y Uso" (sin ícono, sin subtítulo) | "Plan y facturación" con `CreditCard w-8` y subtítulo |
| `/app/documentos-institucionales` | "Documentos institucionales" | "Documentos escolares" |
| `/app/comunicaciones` | "Comunicaciones" | "Mensajes a apoderados" |
| `/app/informes` | "Informes" (sin ícono) | "Informes de estudiantes" con `FileText w-8` |

### Subtítulos y estados vacíos corregidos

- Subtítulos de las 4 rutas actualizados para coincidir con el nuevo nombre de módulo.
- `InstitutionalDocumentList` empty state: "Aún no hay documentos institucionales" → "Aún no tienes documentos escolares".
- Metadata `title` y `description` de `documentos-institucionales` actualizados.

### Navegación validada

El sidebar `src/components/app-sidebar.tsx` ya tenía los nombres correctos. Sin cambios requeridos.

### Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 19. PROMPT 11.2 — Exportación solo con aprobación docente

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Regla de negocio implementada

Un documento escolar solo puede exportarse si: pertenece al usuario autenticado, tiene contenido y tiene `status = "approved"`.

### Cambios aplicados

| Archivo | Cambio |
|---------|--------|
| `src/app/api/exports/institutional-document/[id]/route.ts` | Agrega `status` al select; HTTP 403 si `status !== "approved"` |
| `src/components/institutional-documents/institutional-document-list.tsx` | Botón DOCX deshabilitado visualmente + aviso amber si no aprobado; activo solo si `status === "approved"` |

### Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 20. PROMPT 11.3 — Corrección IA aprobada conectada a gradebook

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Regla implementada

La corrección IA no registra ninguna nota automáticamente. El docente debe presionar "Aprobar y registrar nota" explícitamente.

### Cambios aplicados

| Archivo | Cambio |
|---------|--------|
| `src/app/actions/grading.ts` | Nueva acción `approveAiGradingToGradebook` con validación completa de auth, ownership, evaluación, roster, nota y upsert seguro |
| `src/app/app/evaluar/page.tsx` | Fetcha evaluaciones y las pasa al `AssessmentWizard` |
| `src/components/grading/assessment-wizard.tsx` | Step 4 añade sección "Registrar en libro de notas" con selector de evaluación y botón "Aprobar y registrar nota" |

### Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 21. PROMPT 11.4 — Motor determinístico de bajo logro

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Resumen

Motor determinístico sin IA que detecta bajo logro en `gradebook_entries` y crea sugerencias de apoyo en `reinforcement_suggestions` con `source_type = "deterministic"` e idempotencia por fingerprint.

### Criterios implementados

| Criterio | Umbral | Estado |
|----------|--------|--------|
| Bajo logro individual | `grade_numeric < 4.0` | ✅ |
| Bajo logro grupal | `avg < 4.0` OR `≥40% bajo 4.0` (mín. 3 notas) | ✅ |
| Pendientes sin entrega | Diferido — ya cubierto por alert_engine y teacher_tasks | ✅ |

### Cambios aplicados

| Archivo | Cambio |
|---------|--------|
| `src/app/actions/reinforcement-engine.ts` (nuevo) | Motor determinístico completo |
| `src/app/actions/grading.ts` | Llama motor tras aprobar nota < 4.0 (no bloqueante) |
| `src/components/reinforcement/run-reinforcement-engine-button.tsx` (nuevo) | Botón manual docente |
| `src/app/app/reforzamiento/page.tsx` | Incluye botón en sección de sugerencias |
| `src/components/reinforcement/reinforcement-list.tsx` | Badge "Regla automática" + sección de evidencia |

### Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 22. PROMPT 11.5 — Corrección de encoding en prompts IA y textos técnicos

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Resumen

Se corrigieron textos con encoding roto/mojibake en prompts IA. Único archivo afectado: `src/lib/ai/graph/grading/nodes.ts` (39 ocurrencias). Resto de `src/`, `prompts/` y `docs/` sin hallazgos.

### Validaciones

| Check | Estado |
|---|---|
| `src/` sin mojibake | ✅ |
| `prompts/` sin mojibake | ✅ |
| `docs/` sin mojibake | ✅ |
| prompts IA revisados | ✅ |
| textos visibles revisados | ✅ |
| JSON prompts válidos | N/A (sin archivos JSON en prompts/) |
| `npm run lint` | ✅ |
| `npx tsc --noEmit` | ✅ |
| `npm run build` | ✅ 45 páginas |

---

## 23. PROMPT 11.6 — Auditoría final 100/100

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- **Nota final:** 98/100
- **Cumple 100%:** NO — 98/100 (2 pts. por riesgos de infraestructura documentados, sin defectos de código)
- **Listo para piloto docente:** ✅ SÍ
- **Listo para producción pagada:** ⚠️ SÍ con caveats (verificar MercadoPago E2E + DATABASE_URL Vercel)
- **Bloqueantes piloto:** 0
- **Bloqueantes producción:** 2 (MercadoPago E2E, DATABASE_URL Vercel)
- **Próximos prompts requeridos:** PROMPT 11.7 (MercadoPago E2E), PROMPT 11.8 (DATABASE_URL Vercel)

### Módulos auditados

- 18 rutas docentes + 8 admin + landing ✅
- 21 tablas con RLS ✅
- 13 acciones IA metered ✅
- 19/19 rutas HTTP 200 ✅
- Build 45 páginas ✅
- 0 secretos hardcodeados ✅
- 0 mojibake en src/ ✅
- Aprobación docente obligatoria en todos los flujos críticos ✅

Ver detalle completo en `docs/PROMPT_11_6_FINAL_100_QA_REPORT.md`.

---

## 24. PROMPT 12.1 — Paquete seguro de auditoría Supabase/Storage

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- Paquete ZIP generado en `C:\Users\<developer>\Desktop\PROFEA_SUPABASE_STORAGE_AUDIT_PACKAGE.zip` (0.08 MB)
- **Secretos expuestos:** 0 (57 hits confirmados como falsos positivos — placeholders y nombres de variables)
- Contenido: 23 migraciones SQL + inventario de código + SQL read-only + docs de contexto

### Inventario generado

| Archivo | Contenido |
|---------|-----------|
| `sql/01_supabase_inventory_readonly.sql` | 13 queries SELECT-only para ejecutar en Supabase SQL Editor |
| `code_inventory/supabase_from_references.txt` | 217 referencias `.from("tabla")` en src/ |
| `code_inventory/supabase_storage_references.txt` | 0 referencias — proyecto no usa Supabase Storage |
| `code_inventory/embedding_memory_references.txt` | 65 referencias a embedding/vector/memory |
| `code_inventory/ai_usage_references.txt` | 110 referencias a llamadas IA |
| `reports/migration_schema_summary.txt` | Resumen de schema (21 tablas, 104 policies) |
| `reports/AUDIT_PACKAGE_MANIFEST.md` | Manifiesto completo del paquete |

---

## 25. PROMPT 12.2 — Auditoría exhaustiva Supabase: tablas, storage, embeddings y costos

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- **Tablas analizadas:** 27 (en 23 migraciones)
- **Supabase Storage:** CERO uso — imágenes como base64 a Gemini → $0 costo Storage
- **pgvector:** DESHABILITADO — `CREATE EXTENSION vector` comentado en init.sql
- **`student_memories`:** JSONB estructurado (NO vector) — 1 fila/estudiante — costo bajo
- **Tablas legacy confirmadas:** `documents`, `rubrics`, `assessments`, `style_samples`
- **Tabla de mayor riesgo de crecimiento:** `institutional_documents` (content_md TEXT pesado)
- **Sin retention policies:** riesgo de crecimiento descontrolado en producción

### Proyección de costos

| Docentes | Tier Supabase | Costo estimado/mes |
|----------|--------------|-------------------|
| 10 (piloto) | Free | $0 |
| 100 | Pro ($25) | ~$30 |
| 500 | Pro ($25) | ~$50 |
| 1.000 | Team ($599) | ~$650 |
| 5.000 | Team ($599) | ~$825 |

### Hallazgos críticos

1. `institutional_documents.content_md` — campo más pesado del sistema, candidato a migrar a Storage en escala
2. `usage_events` sin TTL — crece ilimitado (~100 filas/docente/mes)
3. `quality_checks` con 4 GIN indexes — overhead de escritura elevado, verificar uso real
4. Sin retention policies en ninguna tabla — implementar antes de 100 docentes

### Documentos generados

- `docs/PROMPT_12_2_SUPABASE_STORAGE_COST_AUDIT_REPORT.md` — auditoría completa
- `docs/SUPABASE_COST_REDUCTION_PLAN.md` — plan de acción por fase de crecimiento

---

## 26. PROMPT 12.3 — Evidencia real Supabase read-only

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- SQL read-only creado: ✅ `docs/sql/PROMPT_12_3_REAL_SUPABASE_EVIDENCE_READONLY.sql`
- SQL remoto ejecutado: ✅ psql desde `C:\Program Files\PostgreSQL\18\bin\psql.exe` + PGSSLMODE=require
- Output remoto generado: ✅ 60.6 KB — `docs/PROMPT_12_3_REAL_SUPABASE_EVIDENCE_OUTPUT.txt`
- Estado de la DB: **PRE-PILOTO — prácticamente vacía** (1 docente, 1 curso, 1 estudiante, 2 evaluaciones)
- Tablas legacy con 0 filas: ✅ SÍ — documents, rubrics, assessments, style_samples (0 filas)
- GIN indexes con idx_scan = 0: ✅ SÍ — todos 13 (tablas también vacías)
- Storage real usado: ✅ 0 buckets, 0 objetos
- pgvector real activo: ✅ NO — no aparece en pg_extension
- Hallazgo inesperado: tablas LangGraph en remoto (`checkpoint_writes` 72 filas, `checkpoint_blobs` 80 filas) + `student_action_plans` de remote-only migrations
- Próximo prompt recomendado: **PROMPT 12.4A** — DROP seguro de tablas legacy vacías

Ver detalle en `docs/PROMPT_12_3_REAL_SUPABASE_EVIDENCE_REPORT.md`.

---

## 27. PROMPT 12.4A — Drop tablas legacy vacías

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- **4 tablas eliminadas en producción:** `documents`, `rubrics`, `assessments`, `style_samples` (0 filas verificadas)
- **10 archivos de código actualizados:** 3 stubs tipados + 4 acciones editadas + page.tsx + API route 410 + migración
- **FK removida:** `evaluations_rubric_id_fkey` eliminada explícitamente antes del DROP de `rubrics`
- **Migraciones aplicadas:** `20260507000000`, `20260507130000`, `20260509000000` — todas ✅
- **Post-drop verificación:** 0 filas en `information_schema.tables` para las 4 tablas → confirmado

### Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ 0 errores |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 45 páginas |

### Fixes aplicados durante validación

- `prefer-const` en `page.tsx` (`documentsCount`, `assessmentsCount`)
- Tipos propios en stubs: `Document`, `Rubric`, `Assessment` interfaces
- `createRubric` retorno cambiado a `{ success?: true; error?: string }` para compatibilidad con `rubric-builder.tsx`
- `20260507000000_admin_access.sql` — `DROP POLICY IF EXISTS` añadido para idempotencia

Ver detalle completo en `docs/PROMPT_12_4A_DROP_EMPTY_LEGACY_TABLES_REPORT.md`.

---

## 28. PROMPT 12.5 — Simulación futura de costos y rediseño preventivo

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- **Riesgo actual de costo:** Bajo — Free tier, DB prácticamente vacía
- **Riesgo futuro sin optimización a 100 docentes:** Medio — Pro tier necesario, costos controlados
- **Riesgo futuro sin optimización a 500 docentes:** Alto — crecimiento descontrolado en 2 tablas
- **Riesgo futuro sin optimización a 1.000+ docentes:** Crítico — `institutional_documents` y `quality_checks` se convierten en cuellos de botella
- **Tablas con mayor riesgo futuro:** `institutional_documents`, `quality_checks`, `usage_events`, `assessment_submissions`
- **Campos con mayor riesgo futuro:** `content_md`, `improved_content_md`, `original_text`, `improved_text`, `evidence_json` (como copia de datos)
- **Storage recomendado ahora:** NO — activar en Fase C (antes de 500 docentes)
- **Embeddings recomendados ahora:** NO — activar solo con caso de uso probado, solo planes pagados
- **Próximo prompt recomendado:** PROMPT 12.6 — límites de caracteres en Server Actions IA (P0, sin migración)

### Simulación clave

| Docentes | DB anual estimada (normal) | DB anual estimada (intensivo) | Riesgo |
|---:|---:|---:|:---:|
| 10 | ~230 MB | ~590 MB | 🟢 Bajo |
| 100 | ~2,3 GB | ~5,9 GB | 🟡 Medio |
| 500 | ~11,5 GB | ~30 GB | 🟠 Alto |
| 1.000 | ~23 GB | ~59 GB | 🔴 Crítico |
| 5.000 | ~115 GB | ~294 GB | 🔴 Crítico |

### Documentos generados

- `docs/PROMPT_12_5_FUTURE_DATA_COST_SIMULATION_REPORT.md` — análisis técnico completo
- `docs/FUTURE_DATA_COST_OPTIMIZATION_ROADMAP.md` — roadmap ejecutivo para Jorge

---

## 29. PROMPT 12.6 — Límites de texto y compactación en Server Actions

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- **Implementación:** P0 del FUTURE_DATA_COST_OPTIMIZATION_ROADMAP ejecutado completamente
- **Archivos creados:** 1 (`src/lib/data-limits.ts`)
- **Archivos modificados:** 10 Server Actions
- **Campos cubiertos:** 29 campos/arrays en 9 tablas
- **Sin migraciones SQL:** ✅ Ninguna
- **Sin cambios de schema:** ✅ Ninguno
- **Lint:** ✅ 0 errores
- **TypeScript:** ✅ 0 errores
- **Build:** ✅ 45 páginas

### Qué se implementó

| Tipo | Detalle |
|------|---------|
| Helper central | `src/lib/data-limits.ts` con `DATA_LIMITS`, `limitText()`, `assertTextWithinLimit()`, `compactArray()` |
| Texto IA → truncamiento silencioso | `improved_text`, `content_md` (AI), `teacher_notes` (AI), `teacher_feedback` (AI grading), `output_text`, `summary`, `ai_narrative`, `narrative_text` |
| Texto usuario → error claro | `original_text`, `context_text`, `content_md` (manual/edit), `teacher_notes` (manual), `evidence_text`, `teacher_feedback` (manual), `edited_text`, `content_text`, `summary` (manual), `question_text`, `explanation` |
| Arrays IA → truncamiento | `findings` (5), `suggestions` (5), `suggested_actions` (8) |
| JSONB → compactación | `evidence_json` compactado a `{summary, alert_ids, task_ids, gradebook_ids}` (~90% menos) |
| JSONB → compactación | `content_json` en `student_memories` con guard de 2.000 chars |

### Reducción estimada de crecimiento

| Tabla | Antes | Después | Reducción |
|-------|-------|---------|-----------|
| `institutional_documents` | ~230 KB/docente/mes | ~130 KB | ~43% |
| `quality_checks` | ~160 KB/docente/mes | ~60 KB | ~63% |
| `reinforcement_suggestions` | ~80 KB/docente/mes | ~20 KB | ~75% |

### Documentos generados

- `docs/PROMPT_12_6_TEXT_LIMITS_REPORT.md` — reporte técnico completo

---

## 30. PROMPT 12.6Q — QA límites preventivos y UX de contenido IA acortado

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Resultado

- QA de límites PROMPT 12.6 ejecutado: SÍ
- Helper de límites mejorado con metadata: SÍ
- Metadata `storageLimits` agregada: SÍ (5 tablas con columna metadata)
- Componente UX de aviso creado: SÍ (`src/components/shared/content-limit-notice.tsx`)
- Aviso visible en quality checker: SÍ (via `metadata.storageLimits`)
- Aviso visible en documentos escolares: SÍ (via `metadata.storageLimits`)
- Aviso visible en mensajes/reforzamiento/resumen: SÍ (metadata + sufijo en texto)
- Migraciones nuevas: NO
- Storage activado: NO
- Embeddings activados: NO

### Funciones nuevas en `data-limits.ts`

| Función | Propósito |
|---------|-----------|
| `limitTextWithInfo()` | Trunca con sufijo visible + devuelve metadatos |
| `buildLimitNoticeMetadata()` | Construye aviso seguro (solo longitudes, sin texto original) |
| `mergeLimitNotices()` | Combina metadata existente con avisos |
| `hasStorageLimitNotice()` | Detecta aviso en metadata (usada en UI) |
| `AI_TRUNCATION_MARKER` | Constante para detectar sufijo en texto (tablas sin metadata) |

### UI actualizada

| Módulo | Mecanismo |
|--------|-----------|
| Revisor pedagógico | `hasStorageLimitNotice(check.metadata)` |
| Documentos escolares | `hasStorageLimitNotice(doc.metadata)` |
| Reforzamiento | `hasStorageLimitNotice(s.metadata)` |
| Resumen semanal | `narrative_text.includes(AI_TRUNCATION_MARKER)` |
| Mensajes apoderados | `displayText.includes(AI_TRUNCATION_MARKER)` |

Ver detalle en `docs/PROMPT_12_6Q_LIMITS_QA_UX_REPORT.md`.

---

## 31. PROMPT 12.6Q-B — Aviso de truncamiento en UI de corrección IA

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Resultado

- Aviso visible en corrección IA wizard (step 3 HITL + step 4 resultado final): SÍ
- Indicador compacto en tabla libro de notas: SÍ
- Interfaces `Submission` y `GradebookEntry` extendidas con `metadata?: Record<string, unknown> | null`: SÍ
- Migraciones nuevas: NO
- DB modificada: NO
- Build: ✅ 45 páginas · TypeScript: ✅ · Lint: ✅ (0 errores)

### Cobertura final de avisos — 7/7 módulos

| Módulo | Aviso | Mecanismo |
|--------|-------|-----------|
| Revisor pedagógico | `ContentLimitNotice` | `hasStorageLimitNotice(metadata)` |
| Documentos escolares | `ContentLimitNotice` | `hasStorageLimitNotice(metadata)` |
| Mensajes apoderados | `ContentLimitNotice` | `includes(AI_TRUNCATION_MARKER)` |
| Reforzamiento | `ContentLimitNotice` | `hasStorageLimitNotice(metadata)` |
| Resumen semanal | `ContentLimitNotice` | `includes(AI_TRUNCATION_MARKER)` |
| Corrección IA wizard | `ContentLimitNotice` | `length > limit` OR `includes(marker)` |
| Libro de notas tabla | texto compacto `⚠ Acortado por IA` | `includes(marker)` OR `hasStorageLimitNotice` |

Ver detalle en `docs/PROMPT_12_6Q_B_GRADING_LIMIT_NOTICE_REPORT.md`.

---

## 32. PROMPT 12.7 — Retención/TTL de datos temporales

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Resultado

- Política de retención definida: SÍ
- Helper `src/lib/data-retention.ts` creado: SÍ
- Server Action `src/app/actions/data-retention.ts` creada: SÍ
- Dry-run admin (`getDataRetentionDryRun`) creado: SÍ
- Cleanup real (`runDataRetentionCleanup`) creado: SÍ (no expuesto en UI)
- UI admin de revisión en `/app/admin/configuracion`: SÍ
- Migración `expires_at` en `quality_checks`: SÍ
- Limpieza real ejecutada: NO
- Datos borrados: NO
- Storage activado: NO
- Embeddings activados: NO
- Build: ✅ 45 páginas · TypeScript: ✅ · Lint: ✅ (0 errores)

### Política de retención

| Dato | Retención | Acción |
|------|----------:|--------|
| `usage_events` | 90 días | DELETE físico (futuro) |
| `system_events` info | 30 días | DELETE físico (futuro) |
| `system_events` warning | 90 días | DELETE físico (futuro) |
| `system_events` critical | 365 días | DELETE físico (futuro) |
| `quality_checks` draft | 180 días | UPDATE → 'archived' (futuro) |

Ver detalle en `docs/PROMPT_12_7_DATA_RETENTION_TTL_REPORT.md`.

---

## 33. PROMPT 12.7B — Hardening retención dry-run

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Resultado

- Conteo `quality_checks` corregido (Math.max → OR query): SÍ
- Fallback si `expires_at` no existe en remote: SÍ
- UI admin tolera error de dry-run: SÍ (try/catch con log + mensaje claro)
- Migración `expires_at` aplicada con `db push`: SÍ
- Limpieza real ejecutada: NO
- Datos borrados: NO
- Build: ✅ 45 páginas · TypeScript: ✅ · Lint: ✅ (0 errores)

Ver detalle en `docs/PROMPT_12_7B_RETENTION_HARDENING_REPORT.md`.

---

## 34. PROMPT 12.8 — monthly_usage_summaries y agregación de usage_events

**Estado:** ✅ Implementado  
**Fecha:** 2026-05-09

### Resultado

- Tabla `monthly_usage_summaries` creada: SÍ
- RLS habilitado (SELECT owner-only): SÍ
- Función preview `preview_monthly_usage_aggregation` creada: SÍ
- Función agregación `aggregate_monthly_usage_summaries` creada: SÍ
- Funciones restringidas a service_role (no anon/authenticated): SÍ
- Server Actions admin-only creadas: SÍ
- UI admin con preview en `/admin/configuracion`: SÍ
- `db push` ejecutado: SÍ
- Agregación real ejecutada: NO
- `usage_events` borrados: NO
- Storage activado: NO
- Embeddings activados: NO
- Build: ✅ 45 páginas · TypeScript: ✅ · Lint: ✅ (0 errores)

Ver detalle en `docs/PROMPT_12_8_MONTHLY_USAGE_SUMMARIES_REPORT.md`.

---

## 35. PROMPT 11.8A — Auditoría Vercel Environment Variables

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-09

### Resultado

- Variables usadas por código auditadas: SÍ (10 variables, 8 configurables)
- Variables Vercel auditadas: SÍ (7 en Production, 0 en Preview/Development)
- Variables faltantes detectadas: SÍ
- Variables sospechosas detectadas: SÍ (`ANON_KEY` reportada, no visible en CLI)
- `ADMIN_EMAIL_ALLOWLIST` no documentada en `.env.example`: detectado, corregido
- `GEMINI_MODEL` en .env.local pero sin uso en código: detectado
- Secretos expuestos: NO
- Corrección manual requerida en Vercel: SÍ (Preview vacío, posible ANON_KEY)

### Hallazgo crítico

**Preview y Development:** 0 de 7 variables configuradas en Vercel. Cualquier deployment de rama/PR falla sin acceso a DB ni IA.

**Acción requerida (manual en Vercel web):**
1. Verificar y limpiar `ANON_KEY` si existe con `sk_live_...`
2. Extender las 7 variables de Production a Preview
3. Considerar agregar `ADMIN_EMAIL_ALLOWLIST` para bootstrap admin

Ver detalle en `docs/PROMPT_11_8A_VERCEL_ENV_AUDIT_REPORT.md`.

---

## 37. PROMPT 11.7 — MercadoPago E2E

**Estado:** ✅ Ejecutado  
**Fecha:** 2026-05-10

### Resultado

- MP_ACCESS_TOKEN local validado: SÍ (TEST mode, 41 chars)
- MP_ACCESS_TOKEN Vercel Production + Preview: SÍ
- APP_URL Vercel Production + Preview: SÍ
- Checkout auditado: SÍ — fallback inseguro `https://www.tusistema.com` corregido
- Webhook auditado: SÍ — funcional, sin HMAC (documentado como pendiente)
- Subscriptions auditadas: SÍ — webhook actualiza `profiles.plan`, tabla `subscriptions` con schema Stripe heredado sin uso activo
- Gating Free/Pro auditado: SÍ — 9/9 Server Actions IA tienen control de uso
- Billing page usa datos reales: SÍ (no mock — crítico PROMPT 9 resuelto)
- Cobro real ejecutado: NO
- Listo para prueba sandbox/live controlada: SÍ

### Riesgos pendientes para go-live real

1. Webhook sin HMAC (falta `MP_WEBHOOK_SECRET`) — mitigado parcialmente porque el webhook verifica estado consultando a MP
2. `cancel/route.ts` no verifica propiedad del `preapprovalId` — requiere guardar `mp_preapproval_id` en DB
3. Token Vercel no verificable desde CLI — verificar manualmente si es LIVE antes de go-live

Ver detalle en `docs/PROMPT_11_7_MERCADOPAGO_E2E_REPORT.md`.

---

## 38. PROMPT 11.7B � Seguridad MercadoPago

**Estado:** ? Implementado  
**Fecha:** 2026-05-10

### Resultado

- MP_WEBHOOK_SECRET documentado: ? S�
- HMAC webhook implementado: ? S�
- mp_preapproval_id guardado: ? S�
- Cancelaci�n verifica ownership: ? S�
- Subscriptions MP tracking: ? S�
- Migraci�n aplicada: ? S�
- Cobro real ejecutado: NO
- Secretos expuestos: NO

Ver detalle en docs/PROMPT_11_7B_MERCADOPAGO_SECURITY_REPORT.md.

---

## 39. FIX PROD 01 � Error public.documents en /app/informes

**Estado:** ? Corregido / ?? Pendiente deploy  
**Fecha:** 2026-05-10

### Resultado

- Referencias activas a \documents\ en \src\: NO\
- \/app/informes\ corregido: S� (stubbeado)\
- Build local: S�\
- Requiere push/deploy: S�\
- Migraci�n nueva: NO\
- Tabla \documents\ recreada: NO\

Ver detalle en \docs/FIX_PROD_01_DOCUMENTS_TABLE_REPORT.md\.

---

## 40. PROMPT 11.7C � MP_WEBHOOK_SECRET y sandbox readiness

**Estado:** ? Ejecutado
**Fecha:** 2026-05-10

### Resultado

- MP_WEBHOOK_SECRET local: S�
- MP_WEBHOOK_SECRET Vercel Production: S�
- MP_WEBHOOK_SECRET Vercel Preview: S�
- MP_ACCESS_TOKEN modo TEST/LIVE: TEST
- HMAC helper verificado sin secretos reales: S�
- Cobro real ejecutado: NO
- Webhook real ejecutado: NO
- Listo para prueba sandbox oficial: S�

Ver detalle en \docs/PROMPT_11_7C_MP_WEBHOOK_SECRET_SANDBOX_READY_REPORT.md\.

## Actualizacion 2026-05-12
- Se implemento Auth Modal y actualizacion visual a Profe A+
- Todas las paginas de autenticacion se convirtieron en componentes reutilizables conservando rutas estaticas de respaldo.

## 19. Correccion global marca/Auth Modal

Estado: ? Implementado

- Se corrigieron apariciones restantes de PROFEA en UI visible.
- Se extendio Auth Modal a todos los CTAs principales de login/signup.
- Se mantuvieron paginas fallback.

## 20. Ícono A+, metadata y mobile nav

Estado: ✅ Implementado

- Ícono A+ configurado para favicon/app/tab.
- Título de pestaña reducido a `Profe A+ | IA docente`.
- Metadata global actualizada.
- Manifest actualizado o creado.
- Navegación mobile muestra módulos y secciones.
- Acordeones mobile persistentes.
- Validaciones técnicas aprobadas.

## 21. Ícono A+ claro/oscuro

Estado: ✅ Implementado

- Imagen 1 usada para ícono A+ modo normal.
- Imagen 2 usada para ícono A+ modo oscuro.
- Favicon claro/oscuro configurado con `prefers-color-scheme`.
- App icons actualizados.
- Manifest mantenido.
- Logo completo Profe A+ no fue modificado.
- Validaciones técnicas aprobadas.

## 22. Ícono A+ premium

Estado: ✅ Implementado

- Nuevo ícono A+ aplicado donde corresponde usar solo A+.
- Se mantuvo fondo blanco interno y A+ púrpura.
- Se generó fondo exterior transparente para evitar apariencia cuadrada.
- Se agregó borde circular púrpura elegante y sombra sutil.
- Favicon dinámico sincronizado con clase `dark` real de la app via `ThemeAwareFavicon`.
- Se generaron favicons y app icons optimizados con kernel Lanczos3.
- El logo completo Profe A+ no fue modificado.
- Script reutilizable en `scripts/generate-a-plus-icons.mjs`.
- Validaciones técnicas aprobadas.

## 23. Corrección final navegación mobile

Estado: ✅ Implementado

- Se corrigió navegación mobile incompleta.
- Causa raíz: ModeToggle global (absolute top-4 right-4 z-50) tapaba el botón hamburguesa.
- Solución: hamburger movido al lado izquierdo del header, logo centrado, spacer derecho.
- Hamburger mejorado visualmente con borde y dimensiones fijas para mejor tap target.
- Drawer mobile muestra módulos y secciones completas (sin cambios al contenido).
- Administración aparece solo para admin.
- Desktop no fue afectado.
- Validaciones técnicas aprobadas.

## 24. Pulido responsive final

Estado: ✅ Implementado

- Header mobile de landing corregido (logo 120px, sin scale, sin overflow).
- "Iniciar sesión" oculto en mobile; solo "Probar gratis" visible.
- Espacio reservado (pr-12) para ModeToggle global sin superposición.
- Auth Modal corregido: max-h dvh + flex column + header shrink-0.
- Logo del modal reducido (40px), ya no se corta en 320px.
- Body del modal scrolleable internamente con flex-1 + min-h-0.
- Navegación mobile validada (sin cambios).
- Validaciones técnicas aprobadas.
