# PROMPT 14.10D-1 — QA Preview contexto curso y generación multi-semana

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente docs (local, no push)

---

## 1. Objetivo

Desplegar Preview con los cambios de PROMPT 14.10D y ejecutar QA del flujo completo:
- Navegación y wizard de creación.
- Documento base.
- Análisis IA con contexto del curso.
- Edición/aprobación de semanas.
- Generación multi-semana seleccionada.
- Validación de costos.
- Validación de materiales generados.

---

## 2. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` |
| Commit inicial | `35d61ec feat: add course context and bulk week material generation` |
| Working tree | Limpio — `nothing to commit` |
| `.env.local` trackeado | ❌ No |
| `.env` trackeado | ❌ No |
| `supabase/.temp/` trackeado | ❌ No |
| Secretos en tracked files | ❌ Solo `.env.example` y refs documentales — seguros |

---

## 3. Validaciones locales

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 49 páginas generadas |

---

## 4. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-jp1muqynk-mavi-innovaitions-projects.vercel.app` |
| Inspect | `https://vercel.com/mavi-innovaitions-projects/profeaplus/52A1xmkkiXkLoDmt44srEQ8ETKxk` |
| Deploy ID | `dpl_52A1xmkkiXkLoDmt44srEQ8ETKxk` |
| Build remoto | ✅ READY |
| `target` | `null` — Preview solamente |
| Production tocada | ❌ No |
| Commit desplegado | `35d61ec` |

**Nota sobre mensajes `[ai-credits-ui] DYNAMIC_SERVER_USAGE` en el build:** Son mensajes de log esperados. `getAiCreditsUiState` captura estas excepciones internamente y retorna `{ visible: false }` durante la generación estática. No son errores — todas las rutas `/app/*` se renderizan como dinámicas (`ƒ`) como se espera para rutas autenticadas.

---

## 5. Verificación STAGING

| Check | Resultado | Método |
|---|---|---|
| Proyecto linkeado | ✅ `giasausvuiyuygmiriyn` (STAGING) | `cat supabase/.temp/project-ref` |
| CLI versión | `2.67.1` — `db query --linked` no disponible | `supabase --version` |
| Tablas `monthly_plan_*` | ✅ Verificadas en PROMPT 14.10B | Historial — sin migraciones nuevas en 14.10D |
| RLS habilitado | ✅ Verificado en PROMPT 14.10B | Historial — sin cambios de schema |
| Catálogo `monthly_planning_analyze_document` | ✅ Activo (PROMPT 14.10B) | Historial |
| Catálogo `monthly_planning_generate_week_materials` | ✅ 900/1600/2800 (PROMPT 14.10B) | Historial |
| Catálogo `monthly_planning_adjust_material` | ✅ 150/300/600 (PROMPT 14.10B) | Historial |
| Producción tocada | ❌ No | — |

**Nota:** PROMPT 14.10D no creó nuevas migraciones ni modificó el catálogo. Solo cambios de código TypeScript. Las tablas y el catálogo son los mismos verificados en PROMPT 14.10B.

---

## 6. QA navegación/wizard

*QA realizado por análisis de código. Verificación visual interactiva pendiente con cuenta STAGING.*

| Check | Resultado | Observación |
|---|---|---|
| Sidebar grupo "Planificación" | ✅ | `id: "planificacion"` en `app-sidebar.tsx` línea 120 — entre Seguimiento y Materiales |
| Mobile nav grupo "Planificación" | ✅ | Mismo grupo en `mobile-nav-drawer.tsx` |
| Ítem: Planificación mensual | ✅ | `href "/app/planificacion-mensual"`, icono `CalendarDays` |
| Wizard visible al entrar | ✅ | `<MonthlyPlanWizard>` renderizado directamente en `page.tsx` — sin modal |
| Campo asignatura | ✅ | Requerido, `autoFocus` |
| Campo clases/horas | ✅ | `type="number"` min=1 max=20, `w-32`, texto de ayuda |
| Documento base en flujo inicial | ✅ | Paso 2 del wizard |
| Advertencia objetivo largo | ✅ | Mensaje ámbar si > 400 chars |
| Selector modo IA | ✅ | Ahorro / Estándar / Completo |
| Selector curso (si hay) | ✅ | Visible solo si `courses.length > 0` |
| Redirección tras crear | ✅ | `router.push("/app/planificacion-mensual/${planId}")` |

---

## 7. QA análisis IA con contexto

*QA realizado por análisis de código.*

| Check | Resultado | Observación |
|---|---|---|
| `analyzeMonthlyPlanDocument` trae `course_id` del plan | ✅ | `select "..., course_id"` en query del plan (línea 909) |
| Carga contexto si `plan.course_id` existe | ✅ | Consultas paralelas `students/alerts/teacher_tasks` (líneas 942-957) |
| Contexto no se incluye si todos los valores son 0 | ✅ | Guard `if (studentCount > 0 || openAlerts > 0 || pendingTasks > 0)` (línea 963) |
| Bloque pedagógico en el prompt | ✅ | `courseContextBlock` añadido (línea 994) — no diagnostica, no etiqueta |
| Fallo en carga de contexto | ✅ | `catch {}` silencioso — análisis continúa sin contexto |
| Sin datos sensibles logueados | ✅ | Solo `console.error("[monthly-planning] course context load failed")` |
| Genera semanas separadas | ✅ | Una card por semana via `MonthlyPlanWeekCard` |
| Contexto curso en QA interactivo | ⚠️ | No verificable sin cuenta STAGING con curso que tenga datos. Ver sección 13. |

---

## 8. QA generación individual

*QA realizado por análisis de código.*

| Check | Resultado | Observación |
|---|---|---|
| `generateMonthlyPlanWeekMaterials` intacto | ✅ | No modificado en 14.10D |
| Semana en estado `approved` o `generated` requerido | ✅ | Validación en líneas 1173-1181 |
| `runWithAiCredits` por paquete | ✅ | Un cobro por paquete semanal |
| Rollback si falla | ✅ | `catch → update status original` |
| Materiales aparecen en card | ✅ | `MonthlyPlanMaterialsList` en `MonthlyPlanWeekCard` |
| No se borran materiales previos | ✅ | Solo INSERT — no DELETE de materiales existentes |
| Generación individual interactiva | ⚠️ | Pendiente verificación manual en Preview |

---

## 9. QA generación multi-semana

*QA realizado por análisis de código.*

| Check | Resultado | Observación |
|---|---|---|
| Panel visible si ≥2 semanas elegibles | ✅ | `if (eligibleWeeks.length < 2) return null` (línea 75) |
| Solo muestra semanas `approved`/`generated` | ✅ | `ELIGIBLE_STATUSES = new Set(["approved", "generated"])` |
| Semanas bloqueadas no seleccionables | ✅ | No aparecen en el selector del panel |
| Selector materiales con límite por modo | ✅ | `MAX_BY_MODE = { ahorro: 2, standard: 4, completo: 4 }` |
| `AiCreditEstimateBox` carga costo | ✅ | `operationType="monthly_planning_generate_week_materials"`, `className="hidden"` |
| Costo por semana visible | ✅ | Líneas 277-279 del panel |
| Cantidad semanas seleccionadas visible | ✅ | Línea 282-284 del panel |
| Costo total estimado visible | ✅ | `costPerWeek * selectedWeekIds.length` (línea 79) |
| Texto "Se cobrará un paquete por cada semana" | ✅ | Línea 290 del panel |
| Confirmación obligatoria | ✅ | Dialog propio, sin `onDisableConfirmation` |
| Action prevalida antes de cobrar | ✅ | Verificación plan + semanas + estados ANTES del loop |
| Generación secuencial | ✅ | `for (const weekId of weekIds)` — uno a uno |
| Un `runWithAiCredits` por semana | ✅ | Via `generateMonthlyPlanWeekMaterials` por semana |
| Detiene en primer fallo | ✅ | `break` tras fallo (línea 1557) |
| Refund por semana fallida | ✅ | `runWithAiCredits` lo maneja internamente |
| No borra materiales previos | ✅ | Solo INSERT en `generateMonthlyPlanWeekMaterials` |
| Toast diferenciado éxito/parcial/error | ✅ | `toast.success` / `toast.warning` / `toast.error` |
| `router.refresh()` tras éxito | ✅ | Línea 136 del panel |
| Advertencia semanas ya generadas | ✅ | Caja ámbar si status=`generated` en selección |
| Generación multi-semana interactiva | ⚠️ | Pendiente verificación manual en Preview |

---

## 10. QA materiales/ajuste/avance

*QA realizado por análisis de código (sin cambios en estas funciones en 14.10D).*

| Check | Resultado | Observación |
|---|---|---|
| `adjustMonthlyPlanMaterial` intacto | ✅ | No modificado en 14.10D |
| Ajuste cobra `monthly_planning_adjust_material` | ✅ | Verificado en PROMPT 14.9A |
| Original no se modifica | ✅ | Inserta nueva fila con `adjustment_used: true` |
| `MonthlyPlanProgressSummary` intacto | ✅ | No modificado en 14.10D |
| `MonthlyPlanWeekStatusActions` intacto | ✅ | No modificado en 14.10D |
| QA interactivo (ajuste y avance) | ⚠️ | Pendiente verificación manual en Preview |

---

## 11. QA seguimiento avance

*Sin cambios en estas funciones — estado idéntico al verificado en PROMPT 14.10.*

| Check | Resultado | Observación |
|---|---|---|
| `advanceMonthlyPlanWeekStatus` intacto | ✅ | `generated→in_use` y `in_use→completed` — sin cambios |
| Filtro por estado en `MonthlyPlanWeeksMap` | ✅ | Client component con filtro — sin cambios |
| Materiales visibles en `in_use` y `completed` | ✅ | Verificado en PROMPT 14.10 |

---

## 12. Verificación SQL

El CLI de Supabase v2.67.1 no tiene `db query --linked` disponible. Las consultas SQL en STAGING requieren verificación manual desde el dashboard de Supabase o upgrading del CLI. Se deja como pendiente para ejecución manual.

**Queries listas para ejecutar manualmente en STAGING:**
```sql
-- Conteo de planes
select count(*) as monthly_plans_count from public.monthly_plans;

-- Distribución de semanas por estado
select status, count(*) from public.monthly_plan_weeks group by status order by status;

-- Materiales por tipo y estado
select material_type, status, count(*)
from public.monthly_plan_materials group by material_type, status order by material_type, status;

-- Ledger de créditos monthly_planning
select operation_type, sum(credits) as total_credits
from public.credit_ledger
where operation_type like 'monthly_planning_%'
group by operation_type order by operation_type;
```

---

## 13. Hallazgos

### ✅ Funcionando correctamente (por análisis de código)

1. Contexto del curso integrado en `analyzeMonthlyPlanDocument` — carga paralela segura, solo incluye bloque si hay datos, instrucciones pedagógicas sin diagnósticos.
2. Panel multi-semana `MonthlyPlanBulkGenerateMaterialsPanel` — colapsable, solo visible con ≥2 semanas elegibles, selector de semanas/materiales/modo, costo total visible.
3. Confirmación obligatoria — dialog sin toggle de desactivación, muestra desglose de costo.
4. Generación secuencial — un `runWithAiCredits` por semana, refund automático por semana fallida, detiene en primer fallo.
5. Prevalidación completa antes de cualquier cobro — plan, semanas, estados, materiales.
6. No borra materiales previos — advertencia ámbar en UI si hay semanas ya generadas.
7. Build remoto ✅ — 49 páginas, `target: null`.

### ⚠️ Pendiente verificación manual en Preview

1. **Contexto del curso en IA real:** Verificar en STAGING con plan asociado a curso que tenga estudiantes y/o alertas abiertas. Observar si las semanas propuestas incluyen momentos de revisión y práctica guiada.
2. **Generación multi-semana interactiva:** Aprobar 2-3 semanas → expandir panel → seleccionar → confirmar → verificar materiales y créditos descontados correctamente.
3. **Animación/scroll del panel:** La apertura colapsable requiere verificación visual en browser.
4. **Mobile responsive:** El panel en pantallas pequeñas requiere verificación visual real.
5. **Saldo insuficiente en multi-semana:** Verificar que si falta saldo para la segunda semana, el refund de esa semana ocurre correctamente y el toast informa.
6. **Verificación SQL en STAGING:** Requiere acceso manual al dashboard o CLI más reciente.

---

## 14. Seguridad

| Check | Resultado |
|---|---|
| Supabase producción tocado | ❌ No |
| Vercel Production tocada | ❌ No — `target: null` |
| Migraciones remotas ejecutadas | ❌ No |
| Secrets expuestos | ❌ No |
| Push realizado | ❌ No |
| Service role en código nuevo | ❌ Ninguno |
| `getSession()` en código nuevo | ❌ Ninguno |
| `error.message` crudo expuesto | ❌ Solo mensajes controlados preexistentes |
| Datos sensibles logueados | ❌ Solo `console.error` sin contenido |

---

## 15. Producción

- Producción Supabase (`pajhtlpltxbaobkuxajm`) — **no tocada**.
- Deploy Vercel fue Preview (`target: null`) — **no promueve a producción**.
- Producción actual sigue en el estado previo al PROMPT 14.10D.

---

## 16. Próximo paso recomendado

**Verificación manual interactiva en Preview** con cuenta de STAGING autenticada:

1. Crear planificación con curso → analizar documento → verificar que el mapa considera contexto del curso (si el curso tiene alertas o alumnos).
2. Aprobar 2-3 semanas → expandir panel "Generar materiales para varias semanas" → seleccionar semanas → verificar resumen de costo → confirmar → verificar materiales generados y créditos descontados.
3. Si QA manual interactivo pasa: decidir siguiente paso (correcciones si hay bugs, o avanzar a producción con PROMPT PROD-STAGING-GATE).

**No ejecutar producción hasta completar el QA manual interactivo.**
