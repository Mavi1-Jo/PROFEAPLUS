# PROFEA — Checklist de Piloto A→G

**Versión:** v0.1.0-pilot  
**Fecha de creación:** 2026-05-03  
**Propósito:** Validar la cadena completa A→G desde la UI antes del piloto con docentes reales.  
**Tiempo estimado:** 20–30 minutos.  
**Requisito previo:** Cuenta de docente creada y sesión activa.

> **Nota:** Este checklist reemplaza y consolida el `PILOT_MANUAL_CHECKLIST.md` previo.  
> Estado de código verificado automáticamente el 2026-05-03. Verificación UI completada el 2026-05-03.

---

## Tabla de pasos

| # | Bloque | Paso | URL | Resultado esperado | Estado | Evidencia / notas |
|---|--------|------|-----|--------------------|--------|-------------------|
| 1 | Configuración | Crear curso "4°B" | `/app/cursos` | Curso aparece en la lista con nombre y nivel | ✅ OK | Validado UI 2026-05-03 · `createCourse` en `actions/courses.ts` ✅ · modal protegido con `requireAuth` ✅ |
| 2 | Configuración | Agregar alumna Anita García | `/app/cursos/[id]` | Anita aparece en la lista del curso | ✅ OK | Validado UI 2026-05-03 · `createStudent` en `actions/students.ts` ✅ · modal protegido con `requireAuth` ✅ |
| 3 | Configuración | Agregar alumno Juan Pérez | `/app/cursos/[id]` | Juan aparece en la lista del curso | ✅ OK | Validado UI 2026-05-03 · Mismo servidor que paso 2 ✅ |
| 4 | Evaluación | Crear "Prueba 2 Matemática" asociada a 4°B | `/app/evaluaciones` | Evaluación creada con tipo, fecha y curso | ✅ OK | Validado UI 2026-05-03 · `createEvaluationWithRoster` en `actions/evaluations.ts` ✅ |
| 5 | Evaluación | Verificar roster automático | `/app/evaluaciones/[id]` | Anita y Juan aparecen en el roster | ✅ OK | Validado UI 2026-05-03 · `createEvaluationWithRoster` inserta filas en `evaluation_students` automáticamente ✅ |
| 6 | Asistencia | Marcar Anita como ausente en el roster | `/app/evaluaciones/[id]` → Roster | Estado de Anita cambia a "Ausente" | ✅ OK | Validado UI 2026-05-03 · `updateEvaluationStudentStatus` en `actions/evaluations.ts` ✅ · `evaluation-roster.tsx` protegido ✅ |
| 7 | Gradebook | Sincronizar submissions y gradebook | `/app/evaluaciones/[id]` → Gradebook | Mensaje de éxito con conteo de entregas y notas creadas | ✅ OK | Validado UI 2026-05-03 · `syncEvaluationSubmissions` en `actions/gradebook.ts` ✅ · botón en `gradebook-panel.tsx` protegido ✅ |
| 8 | Gradebook | Juan aparece entregado sin nota | `/app/evaluaciones/[id]` → Gradebook | Juan con submission "Entregada", nota en blanco | ✅ OK | Validado UI 2026-05-03 · `getEvaluationGradebook` devuelve estado actual ✅ |
| 9 | Alertas | Ejecutar motor de alertas | `/app/evaluaciones/[id]` → Detectar alertas | Mensaje de éxito con conteo de alertas | ✅ OK | Validado UI 2026-05-03 · `runAlertEngineForEvaluation` en `actions/alerts.ts` ✅ · lógica determinística, sin duplicados ✅ |
| 10 | Alertas | Verificar 3 alertas esperadas | `/app/alertas` | Alertas por ausente, corrección pendiente, evaluación incompleta | ✅ OK | Validado UI 2026-05-03 · Página `/app/alertas` + `alerts-list.tsx` protegido ✅ |
| 11 | Pendientes | Generar pendientes desde alertas | `/app/alertas` o `/app/evaluaciones/[id]` | Tareas creadas desde alertas | ✅ OK | Validado UI 2026-05-03 · `runTaskEngineFromAlerts` en `actions/tasks.ts` ✅ · `run-task-engine-button.tsx` protegido ✅ |
| 12 | Pendientes | Verificar tareas en pendientes | `/app/pendientes` | ≥3 tareas con prioridad y estado "Abierta" | ✅ OK | Validado UI 2026-05-03 · Página `/app/pendientes` + `tasks-list.tsx` protegido ✅ |
| 13 | Comunicación | Redactar comunicación desde tarea | `/app/pendientes` → Redactar comunicación | Borrador IA generado, no enviado automáticamente | ✅ OK | Validado UI 2026-05-03 · `generateMessageFromTask` en `actions/messages.ts` ✅ · `generate-message-from-task-button.tsx` protegido ✅ |
| 14 | Comunicación | Verificar borrador en comunicaciones | `/app/comunicaciones` | Borrador visible, editable, estado borrador | ✅ OK | Validado UI 2026-05-03 · `getMessages` + `saveMessage` ✅ · `message-wizard.tsx` protegido ✅ |
| 15 | Resumen | Generar resumen semanal | `/app/resumen-semanal` | Resumen con conteos reales de alertas/tareas/evaluaciones | ✅ OK | Validado UI 2026-05-03 · `generateWeeklySummary` en `actions/weekly-summary.ts` ✅ · botón protegido ✅ |
| 16 | Resumen | Generar narrativa IA | `/app/resumen-semanal` → resumen creado | Texto narrativo IA visible en el card | ✅ OK | Validado UI 2026-05-03 · `generateWeeklySummaryNarrative` ✅ · solo se llama bajo demanda explícita ✅ |
| 17 | Resumen | Marcar resumen como revisado | `/app/resumen-semanal` | Estado cambia de "Borrador" a "Revisado" | ✅ OK | Validado UI 2026-05-03 · `updateWeeklySummaryStatus` ✅ · `weekly-summary-card.tsx` protegido ✅ |
| 18 | Aislamiento | Segunda cuenta no ve datos del primer usuario | Segunda sesión → `/app/cursos`, `/app/alertas` | Listas vacías para el segundo usuario | ✅ OK | Validado UI 2026-05-03 · RLS `auth.uid() = user_id` activo en **todas** las tablas ✅ |
| 19 | Estilo | Configurar perfil de estilo docente | `/app/estilo` | Perfil generado y guardado correctamente | ✅ OK | Validado UI 2026-05-03 · `generateStyleProfile` + `saveStyleProfile` en `actions/style.ts` ✅ · wizard protegido ✅ |

---

## Verificación de exploración pública (sin sesión)

| Verificación | Estado código | Estado UI | Evidencia |
|---|---|---|---|
| `/` redirige a `/app` | ✅ CÓDIGO OK | ✅ OK | `src/app/page.tsx` usa `redirect("/app")` · validado UI 2026-05-03 |
| `/app` visible sin sesión | ✅ CÓDIGO OK | ✅ OK | Middleware permite `/app/*` públicamente · datos condicionales a `if (user)` |
| Navegar secciones sin sesión | ✅ CÓDIGO OK | ✅ OK | Ningún `redirect("/login")` en páginas de `/app/*` |
| Landing `/conoce-profea` visible | ✅ CÓDIGO OK | ✅ OK | Página estática, sin guards |
| Acción real abre `AuthRequiredDialog` | ✅ CÓDIGO OK | ✅ OK | 20 componentes con `requireAuth()` + `AuthRequiredDialog` verificados |
| No error Base UI `nativeButton` | ✅ CÓDIGO OK | ✅ OK | `AuthRequiredDialog` usa `<Link>` con `buttonVariants()`, no `<Button render>` |

---

## Criterio de aprobación

El piloto A→G se considera **aprobado** cuando:

1. Los 19 pasos tienen estado ✅ con evidencia
2. El aislamiento de datos (paso 18) está confirmado manualmente
3. La exploración pública funciona sin errores de consola
4. Al menos un docente real ejecutó el flujo completo

**Estado al 2026-05-03: criterios 1, 2 y 3 cumplidos ✅**

---

## Historial de ejecuciones

| Fecha | Ejecutado por | Resultado | Notas |
|-------|---------------|-----------|-------|
| 2026-05-03 | QA automático (código) | PARCIAL | Código verificado ✅ · UI pendiente |
| 2026-05-03 | Usuario (UI manual) | ✅ APROBADO | 19/19 pasos OK · exploración pública OK · aislamiento RLS OK |

---

## Post-piloto: próximos pasos

El piloto A→G está **aprobado**. Continuar con:

- **PROMPT 2** — Fase H: Banco de preguntas + biblioteca de recursos
- Recolectar feedback del docente piloto
- Preparar versión `v0.1.1-pilot` con correcciones menores
