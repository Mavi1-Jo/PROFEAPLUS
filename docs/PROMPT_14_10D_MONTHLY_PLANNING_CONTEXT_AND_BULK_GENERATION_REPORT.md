# PROMPT 14.10D — Contexto curso IA y generación multi-semana

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Dos mejoras controladas al módulo Planificación mensual:

**Objetivo A:** Cuando el plan tiene `course_id`, la IA que analiza el documento y propone el mapa mensual debe considerar el contexto resumido del curso (estudiantes, alertas, tareas), manteniendo altas expectativas y sin diagnosticar.

**Objetivo B:** Permitir al profesor seleccionar varias semanas aprobadas y generar paquetes de materiales para todas en una sola operación, con costo total visible y confirmación obligatoria.

---

## 2. Auditoría previa

| Check | Resultado | Decisión |
|---|---|---|
| `getMonthlyPlanningCourseContext` exportada | ✅ Sí, en monthly-planning.ts líneas 444-484 | Reutilizar consultas SQL en contexto de analyze para evitar doble auth |
| `analyzeMonthlyPlanDocument` prompt IA | ✅ Construido como string con plan + doc | Añadir bloque `courseContextBlock` condicionalmente |
| `generateMonthlyPlanWeekMaterials` | ✅ Completo con `runWithAiCredits` | Reutilizar directamente en loop multi-semana |
| `AiCreditEstimateBox` con `onEstimateLoaded` | ✅ Callback disponible | Usar para obtener costo por semana |
| `AiCreditModeSelector` | ✅ Props `selectedMode`, `onModeChange` | Reutilizar en panel |
| `AiCreditConfirmationDialog` con/sin `onDisableConfirmation` | ✅ Opcional | Crear dialog propio para mostrar total multiplicado |
| `ALLOWED_MATERIAL_TYPES` y `MAX_MATERIALS_BY_MODE` | ✅ Definidos en scope del archivo | Reutilizar directamente |
| `isValidCreditMode` | ✅ Definida en línea 205 | Reutilizar |

---

## 3. Contexto de curso integrado en IA

| Elemento | Implementación | Seguridad |
|---|---|---|
| `studentCount` | `students.count` por `course_id` (same supabase client, user ya verificado) | RLS owner-only, sin service_role |
| `openAlerts` | `alerts.count` por `course_id + status=open` | RLS owner-only |
| `pendingTasks` | `teacher_tasks.count` por `course_id + status=open` | RLS owner-only |
| Prompt IA | Bloque `courseContextBlock` añadido entre datos del plan y documento, solo si algún valor > 0 | No loguea datos, no expone contenido sensible |
| Sin curso | `courseContextBlock = ""` — el análisis continúa normalmente | No falla, no inventa contexto |
| Error de carga | `catch {}` silencioso con `console.error` sin datos sensibles | Análisis continúa sin contexto |

**Bloque de contexto en el prompt (solo cuando hay datos):**
```
Contexto resumido del curso:
- Estudiantes registrados: X
- Alertas abiertas: Y
- Tareas pendientes del docente: Z

Instrucciones pedagógicas sobre el contexto del curso:
Usa este contexto para proponer una progresión realista del mes. Si hay alertas abiertas o
tareas pendientes, considera incluir momentos de revisión, práctica guiada y evaluación
formativa. Mantén altas expectativas curriculares y evita diagnósticos o etiquetas sobre
los estudiantes. El resultado siempre es una propuesta editable y validada por el docente.
```

---

## 4. Generación multi-semana

| Elemento | Resultado |
|---|---|
| Action nueva | `generateMonthlyPlanSelectedWeeksMaterials(planId, { weekIds, materialTypes, creditMode })` |
| Semanas elegibles | `approved`, `generated` |
| Semanas bloqueadas | `proposed`, `generating`, `in_use`, `completed`, `archived` |
| Materiales seleccionables | `week_plan`, `guide`, `test`, `teacher_checklist` (mismos 4 del paquete individual) |
| Límite por modo | Ahorro=2, Estándar=4, Completo=4 |
| Prevalidación | Todas las semanas validadas antes del primer `runWithAiCredits` |
| Generación | Secuencial — un `runWithAiCredits` por semana via `generateMonthlyPlanWeekMaterials` |
| Fallo parcial | Detiene en primer fallo; informa semanas generadas + semana pendiente |
| Refund | Automático por semana fallida — `runWithAiCredits` lo maneja internamente |
| Materiales previos | No se eliminan — se crea nueva versión en borrador |
| Límite máximo | 5 semanas por operación |

**Decisión documentada sobre fallo parcial:** Se detiene en el primer fallo para evitar resultados incompletos difíciles de revisar. El usuario recibe las semanas generadas y puede reintentar la semana pendiente individualmente.

---

## 5. Economía de Créditos IA

- **Operation type:** `monthly_planning_generate_week_materials` (existente, sin cambios)
- **Costo por semana:**

| Modo | Créditos |
|---|---|
| Ahorro | ~900 |
| Estándar | ~1.600 |
| Completo | ~2.800 |

- **Cálculo total:** `costPerWeek × selectedWeekIds.length` (calculado en UI via `effectiveCost()`)
- **Confirmación obligatoria:** Sí — dialog sin toggle de desactivación
- **Refund por semana:** Sí — manejado internamente por `runWithAiCredits` en cada iteración
- **Saldo insuficiente:** `runWithAiCredits` retorna error controlado → action retorna `{ ok: false, error }` → toast de error en UI

---

## 6. UX implementada

- **Panel multi-semana:** `MonthlyPlanBulkGenerateMaterialsPanel` — colapsable, solo visible si hay ≥2 semanas elegibles
- **Selector semanas:** Botones toggle con estado (Aprobada/Generada), etiqueta de semana, checkmark visual
- **Selector materiales:** Pills toggle, límite dinámico por modo, disabled visual si se alcanza el máximo
- **Selector modo:** `AiCreditModeSelector` reutilizado
- **Costo total:** Caja con costo por semana, semanas seleccionadas y total estimado. Solo visible cuando hay semanas seleccionadas y el estimate cargó.
- **Confirmación:** Dialog propio (no `AiCreditConfirmationDialog`) — muestra total multiplicado, no tiene opción de desactivar
- **Advertencia materiales previos:** Caja ámbar cuando alguna semana seleccionada ya tiene materiales (status=`generated`)
- **Mensajes docentes:** Toast de éxito / advertencia parcial / error según resultado
- **Ubicación:** Antes del `MonthlyPlanWeeksMap` en la sección "Mapa mensual sugerido" de `/app/planificacion-mensual/[id]`

---

## 7. Seguridad

| Check | Resultado |
|---|---|
| Production Supabase tocada | ❌ No |
| Vercel Production tocada | ❌ No |
| Migraciones remotas ejecutadas | ❌ No |
| Secrets expuestos | ❌ No |
| Push realizado | ❌ No |
| Service role en código nuevo | ❌ Ninguno |
| `getSession()` en código nuevo | ❌ Ninguno |
| `error.message` crudo expuesto | ❌ Solo mensajes controlados (preexistentes aprobados en 14.9A) |
| Prompt IA logueado | ❌ No |
| Documento base logueado | ❌ No |
| Datos de estudiantes logueados | ❌ No |
| Nueva operación de catálogo | ❌ No |
| Matriz de créditos modificada | ❌ No |

---

## 8. Qué NO se implementó todavía

- **Descuento por lote:** No — costo total es suma directa sin descuento
- **Nueva operación de catálogo:** No — usa `monthly_planning_generate_week_materials` existente
- **Exportación de planificación:** No — fuera de alcance
- **Imágenes en materiales:** No — fuera de alcance
- **Generación en paralelo (multi-semana):** No — se eligió secuencial para mejor control de errores
- **Query params para filtro de estado en weeks map:** No — fase posterior
- **Colapsable para documento base en detalle:** No — mejora visual posterior

---

## 9. Validaciones

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ OK — 49+ páginas |

---

## 10. Riesgos pendientes

1. **Fallo parcial en multi-semana:** Si se generan 2 de 3 semanas y la tercera falla, el usuario debe reintentar la tercera manualmente. UI lo informa claramente con toast de advertencia.
2. **Costo real vs. estimado:** `AiCreditEstimateBox` muestra estimado, el costo final puede variar según la respuesta IA. Esto es comportamiento heredado del sistema de créditos.
3. **Contexto del curso en analyze:** Si el curso tiene datos privados que no deberían influir en la IA, el contexto actualmente solo expone conteos (sin nombres, sin diagnósticos). Riesgo pedagógico mínimo.
4. **Timeout en generación multi-semana:** Generar 5 semanas en secuencia puede tomar tiempo. No hay timeout configurado. Si el navegador pierde conexión a mitad, las semanas ya generadas quedan correctamente guardadas.

---

## 11. Próximo paso recomendado

**Verificación manual en Preview/STAGING** con cuenta autenticada:
1. Crear plan con curso → analizar documento → verificar que el mapa propuesto refleja el contexto del curso (si hay alertas o tareas).
2. Aprobar 2-3 semanas → expandir el panel multi-semana → seleccionar semanas → verificar resumen de costo → confirmar → verificar toast y materiales generados.
3. Si QA manual pasa: ejecutar `npx vercel --prod` para promover a producción.

Luego: **PROMPT 14.10E** — mejoras de UX adicionales o integración de contexto del curso en la generación de materiales por semana (`generateMonthlyPlanWeekMaterials`).
