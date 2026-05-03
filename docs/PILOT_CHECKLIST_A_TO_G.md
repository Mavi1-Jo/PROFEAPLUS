# PROFEA — Checklist de Piloto A→G

**Versión:** v0.1.0-pilot  
**Fecha de creación:** 2026-05-03  
**Propósito:** Validar la cadena completa A→G desde la UI antes del piloto con docentes reales.  
**Tiempo estimado:** 20–30 minutos.  
**Requisito previo:** Cuenta de docente creada y sesión activa.

> **Nota:** Este checklist reemplaza y consolida el `PILOT_MANUAL_CHECKLIST.md` previo.  
> Estado de código verificado automáticamente el 2026-05-03. Verificación UI requiere ejecución manual por parte del usuario.

---

## Tabla de pasos

| # | Bloque | Paso | URL | Resultado esperado | Estado | Evidencia / notas |
|---|--------|------|-----|--------------------|--------|-------------------|
| 1 | Configuración | Crear curso "4°B" | `/app/cursos` | Curso aparece en la lista con nombre y nivel | PENDING UI | `createCourse` en `actions/courses.ts` ✅ · modal protegido con `requireAuth` ✅ |
| 2 | Configuración | Agregar alumna Anita García | `/app/cursos/[id]` | Anita aparece en la lista del curso | PENDING UI | `createStudent` en `actions/students.ts` ✅ · modal protegido con `requireAuth` ✅ |
| 3 | Configuración | Agregar alumno Juan Pérez | `/app/cursos/[id]` | Juan aparece en la lista del curso | PENDING UI | Mismo servidor que paso 2 ✅ |
| 4 | Evaluación | Crear "Prueba 2 Matemática" asociada a 4°B | `/app/evaluaciones` | Evaluación creada con tipo, fecha y curso | PENDING UI | `createEvaluationWithRoster` en `actions/evaluations.ts` ✅ |
| 5 | Evaluación | Verificar roster automático | `/app/evaluaciones/[id]` | Anita y Juan aparecen en el roster | PENDING UI | `createEvaluationWithRoster` inserta filas en `evaluation_students` automáticamente ✅ |
| 6 | Asistencia | Marcar Anita como ausente en el roster | `/app/evaluaciones/[id]` → Roster | Estado de Anita cambia a "Ausente" | PENDING UI | `updateEvaluationStudentStatus` en `actions/evaluations.ts` ✅ · `evaluation-roster.tsx` protegido ✅ |
| 7 | Gradebook | Sincronizar submissions y gradebook | `/app/evaluaciones/[id]` → Gradebook | Mensaje de éxito con conteo de entregas y notas creadas | PENDING UI | `syncEvaluationSubmissions` en `actions/gradebook.ts` ✅ · botón en `gradebook-panel.tsx` protegido ✅ |
| 8 | Gradebook | Juan aparece entregado sin nota | `/app/evaluaciones/[id]` → Gradebook | Juan con submission "Entregada", nota en blanco | PENDING UI | `getEvaluationGradebook` devuelve estado actual ✅ |
| 9 | Alertas | Ejecutar motor de alertas | `/app/evaluaciones/[id]` → Detectar alertas | Mensaje de éxito con conteo de alertas | PENDING UI | `runAlertEngineForEvaluation` en `actions/alerts.ts` ✅ · lógica determinística, sin duplicados ✅ |
| 10 | Alertas | Verificar 3 alertas esperadas | `/app/alertas` | Alertas por ausente, corrección pendiente, evaluación incompleta | PENDING UI | Página `/app/alertas` + `alerts-list.tsx` protegido ✅ |
| 11 | Pendientes | Generar pendientes desde alertas | `/app/alertas` o `/app/evaluaciones/[id]` | Tareas creadas desde alertas | PENDING UI | `runTaskEngineFromAlerts` en `actions/tasks.ts` ✅ · `run-task-engine-button.tsx` protegido ✅ |
| 12 | Pendientes | Verificar tareas en pendientes | `/app/pendientes` | ≥3 tareas con prioridad y estado "Abierta" | PENDING UI | Página `/app/pendientes` + `tasks-list.tsx` protegido ✅ |
| 13 | Comunicación | Redactar comunicación desde tarea | `/app/pendientes` → Redactar comunicación | Borrador IA generado, no enviado automáticamente | PENDING UI | `generateMessageFromTask` en `actions/messages.ts` ✅ · `generate-message-from-task-button.tsx` protegido ✅ |
| 14 | Comunicación | Verificar borrador en comunicaciones | `/app/comunicaciones` | Borrador visible, editable, estado borrador | PENDING UI | `getMessages` + `saveMessage` ✅ · `message-wizard.tsx` protegido ✅ |
| 15 | Resumen | Generar resumen semanal | `/app/resumen-semanal` | Resumen con conteos reales de alertas/tareas/evaluaciones | PENDING UI | `generateWeeklySummary` en `actions/weekly-summary.ts` ✅ · botón protegido ✅ |
| 16 | Resumen | Generar narrativa IA | `/app/resumen-semanal` → resumen creado | Texto narrativo IA visible en el card | PENDING UI | `generateWeeklySummaryNarrative` ✅ · solo se llama bajo demanda explícita ✅ |
| 17 | Resumen | Marcar resumen como revisado | `/app/resumen-semanal` | Estado cambia de "Borrador" a "Revisado" | PENDING UI | `updateWeeklySummaryStatus` ✅ · `weekly-summary-card.tsx` protegido ✅ |
| 18 | Aislamiento | Segunda cuenta no ve datos del primer usuario | Segunda sesión → `/app/cursos`, `/app/alertas` | Listas vacías para el segundo usuario | PENDING UI | RLS `auth.uid() = user_id` activo en **todas** las tablas ✅ (verificado en 17 migraciones) |
| 19 | Estilo | Configurar perfil de estilo docente | `/app/estilo` | Perfil generado y guardado correctamente | PENDING UI | `generateStyleProfile` + `saveStyleProfile` en `actions/style.ts` ✅ · wizard protegido ✅ |

---

## Verificación de exploración pública (sin sesión)

| Verificación | Estado código | Estado UI | Evidencia código |
|---|---|---|---|
| `/` redirige a `/app` | ✅ CÓDIGO OK | PENDING UI | `src/app/page.tsx` usa `redirect("/app")` |
| `/app` visible sin sesión | ✅ CÓDIGO OK | PENDING UI | `middleware.ts` permite `/app/*` públicamente; datos condicionales a `if (user)` |
| Navegar secciones sin sesión | ✅ CÓDIGO OK | PENDING UI | Ningún `redirect("/login")` en páginas de `/app/*` |
| Landing `/conoce-profea` visible | ✅ CÓDIGO OK | PENDING UI | Página estática, sin guards |
| Acción real abre `AuthRequiredDialog` | ✅ CÓDIGO OK | PENDING UI | 20 componentes con `requireAuth()` + `AuthRequiredDialog` verificados |
| No error Base UI `nativeButton` | ✅ CÓDIGO OK | PENDING UI | `AuthRequiredDialog` usa `<Link>` con `buttonVariants()`, no `<Button render>` |

---

## Instrucciones para ejecución manual

El usuario debe seguir estos pasos desde su propio terminal (donde están configuradas las credenciales de Supabase):

### 1. Iniciar servidor

```powershell
cd "C:\Users\Jorge\Desktop\PROFEAPLUS\PROFEAPLUS"
# Matar proceso existente en puerto 3000 si lo hay
$p = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue
if ($p) { Stop-Process -Id $p.OwningProcess -Force }
# Limpiar caché
if (Test-Path ".next") { Remove-Item ".next" -Recurse -Force }
# Iniciar
npm run dev
```

### 2. Validar exploración pública (ventana incógnito)

1. Abrir `http://localhost:3000` → debe redirigir a `/app`
2. Navegar por las secciones — debe verse la UI sin datos, con banner de demo
3. Presionar "Añadir Curso" → debe aparecer `AuthRequiredDialog`
4. Ir a `/app/comunicaciones` → presionar "Siguiente" hasta "Generar Mensaje" → debe aparecer modal
5. Abrir DevTools (F12) → Console → no debe aparecer error "nativeButton"

### 3. Ejecutar los 19 pasos (con sesión iniciada)

Con una cuenta activa en `/login`, ejecutar los pasos 1-19 de la tabla anterior en orden. Para cada uno:
- Ejecutar la acción
- Verificar el resultado esperado
- Anotar ✅ OK / ⚠️ WARNING / ❌ ERROR en la columna "Estado"

### 4. Datos de prueba recomendados

| Campo | Valor |
|-------|-------|
| Nombre curso | 4°B |
| Nivel | 4to Básico |
| Alumna 1 | Anita García |
| Alumno 2 | Juan Pérez |
| Evaluación | Prueba 2 Matemática |
| Asignatura | Matemática |
| Tipo | Prueba / test |
| Texto para estilo | "Estimado apoderado, junto con saludar, quisiera comentar que durante las últimas clases se ha observado una participación positiva del estudiante. Se sugiere continuar reforzando hábitos de estudio en casa, manteniendo una comunicación constante con el colegio para apoyar su proceso de aprendizaje." |

---

## Criterio de aprobación

El piloto A→G se considera **aprobado** cuando:

1. Los 19 pasos tienen estado ✅ con evidencia
2. El aislamiento de datos (paso 18) está confirmado manualmente
3. La exploración pública funciona sin errores de consola
4. Al menos un docente real ejecutó el flujo completo

---

## Historial de ejecuciones

| Fecha | Ejecutado por | Resultado | Notas |
|-------|---------------|-----------|-------|
| 2026-05-03 | QA automático (código) | PARCIAL | Código verificado ✅ · 19 pasos pendientes de confirmación manual UI |

---

## Post-piloto: próximos pasos

Si el piloto A→G pasa → continuar con:

- **PROMPT 2** — Fase H: Banco de preguntas + biblioteca de recursos
- Recolectar feedback del docente piloto
- Preparar versión `v0.1.1-pilot` con correcciones menores
