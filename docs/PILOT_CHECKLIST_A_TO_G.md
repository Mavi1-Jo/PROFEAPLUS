# PROFEA — Checklist de Piloto A→G

**Versión:** v0.1.0-pilot  
**Fecha de creación:** 2026-05-03  
**Propósito:** Validar la cadena completa A→G desde la UI antes del piloto con docentes reales.  
**Tiempo estimado:** 20–30 minutos.  
**Requisito previo:** Cuenta de docente creada y sesión activa.

> **Nota:** Este checklist reemplaza y consolida el `PILOT_MANUAL_CHECKLIST.md` previo. Todos los pasos tienen estado PENDING hasta que sean ejecutados y validados manualmente.

---

## Tabla de pasos

| # | Bloque | Paso | URL | Resultado esperado | Estado | Evidencia / notas |
|---|--------|------|-----|--------------------|--------|-------------------|
| 1 | Configuración | Crear curso "4°B" | `/app/cursos` | Curso aparece en la lista con nombre y nivel | PENDING | |
| 2 | Configuración | Agregar alumna Anita García | `/app/cursos/[id]` | Anita aparece en la lista del curso | PENDING | |
| 3 | Configuración | Agregar alumno Juan Pérez | `/app/cursos/[id]` | Juan aparece en la lista del curso | PENDING | |
| 4 | Evaluación | Crear "Prueba 2 Matemática" asociada a 4°B | `/app/evaluaciones` | Evaluación creada con tipo, fecha y curso | PENDING | |
| 5 | Evaluación | Verificar roster automático | `/app/evaluaciones/[id]` | Anita y Juan aparecen en el roster | PENDING | |
| 6 | Asistencia | Marcar Anita como ausente en el roster | `/app/evaluaciones/[id]` → pestaña Roster | Estado de Anita cambia a "Ausente" | PENDING | |
| 7 | Gradebook | Sincronizar submissions y gradebook | `/app/evaluaciones/[id]` → pestaña Gradebook → Sincronizar | Mensaje de éxito con conteo de entregas y notas creadas | PENDING | |
| 8 | Gradebook | Juan aparece entregado sin nota | `/app/evaluaciones/[id]` → pestaña Gradebook | Juan con submission status "Entregada", nota en blanco | PENDING | |
| 9 | Alertas | Ejecutar motor de alertas | `/app/evaluaciones/[id]` → Detectar alertas | Éxito: N alertas creadas | PENDING | |
| 10 | Alertas | Verificar 3 alertas esperadas | `/app/alertas` | Al menos: alumno ausente (Anita), corrección pendiente (Juan), evaluación incompleta | PENDING | |
| 11 | Pendientes | Generar pendientes desde alertas | `/app/alertas` o `/app/evaluaciones/[id]` → Generar pendientes | Éxito: tareas creadas desde las alertas | PENDING | |
| 12 | Pendientes | Verificar tareas en pendientes | `/app/pendientes` | Al menos 3 tareas con prioridad y estado "Abierta" | PENDING | |
| 13 | Comunicación | Redactar comunicación desde tarea | `/app/pendientes` → botón "Redactar comunicación" | Borrador generado con IA, editable, guardado en comunicaciones | PENDING | |
| 14 | Comunicación | Verificar borrador en comunicaciones | `/app/comunicaciones` | Mensaje aparece como borrador editable, no enviado | PENDING | |
| 15 | Resumen | Generar resumen semanal | `/app/resumen-semanal` → Generar resumen semanal | Resumen creado con conteos reales de alertas, tareas, evaluaciones | PENDING | |
| 16 | Resumen | Generar narrativa IA | `/app/resumen-semanal` → resumen creado → Generar narrativa con IA | Narrativa redactada por IA visible en el card | PENDING | |
| 17 | Resumen | Marcar resumen como revisado | `/app/resumen-semanal` → Marcar revisado | Estado cambia de "Borrador" a "Revisado" | PENDING | |
| 18 | Aislamiento | Segunda cuenta no ve datos del primer usuario | Crear segunda cuenta → navegar `/app` | Cursos, alumnos, alertas y tareas vacíos para el segundo usuario | PENDING | |
| 19 | Estilo | Configurar perfil de estilo docente | `/app/estilo` | Pegar textos → Analizar → Perfil generado → Guardar | PENDING | |

---

## Checklist de validación por bloque

### Bloque 1 — Configuración inicial (pasos 1–3)
- [ ] Curso "4°B" creado y visible
- [ ] Anita García en el curso
- [ ] Juan Pérez en el curso

### Bloque 2 — Evaluación (pasos 4–5)
- [ ] Evaluación "Prueba 2 Matemática" creada con curso y tipo
- [ ] Roster generado automáticamente con ambos alumnos

### Bloque 3 — Asistencia y gradebook (pasos 6–8)
- [ ] Anita marcada como ausente
- [ ] Submissions y gradebook sincronizados
- [ ] Juan con entrega registrada, sin nota

### Bloque 4 — Alertas (pasos 9–10)
- [ ] Motor de alertas ejecutado sin error
- [ ] Mínimo 3 alertas visibles: ausencia, corrección pendiente, evaluación incompleta

### Bloque 5 — Pendientes (pasos 11–12)
- [ ] Pendientes generados desde alertas
- [ ] Mínimo 3 tareas en `/app/pendientes`

### Bloque 6 — Comunicaciones (pasos 13–14)
- [ ] Borrador generado con IA desde tarea
- [ ] Borrador editable visible en `/app/comunicaciones`

### Bloque 7 — Resumen semanal (pasos 15–17)
- [ ] Resumen semanal generado con datos reales
- [ ] Narrativa IA generada
- [ ] Resumen marcado como "Revisado"

### Bloque 8 — Aislamiento y estilo (pasos 18–19)
- [ ] Segunda cuenta no ve datos del primer usuario (RLS validado manualmente)
- [ ] Perfil de estilo docente generado y guardado

---

## Verificación de exploración pública (sin sesión)

Ejecutar en ventana incógnito antes de completar el checklist:

| Verificación | Resultado esperado | Estado |
|---|---|---|
| Acceder a `/app` sin sesión | Se muestra la app con banner de demo, sin datos | PENDING |
| Presionar cualquier botón de acción | Aparece `AuthRequiredDialog` con "Crear cuenta gratis" / "Ya tengo cuenta" / "Seguir explorando" | PENDING |
| Navegar entre secciones sin sesión | Todas las secciones se pueden explorar visualmente | PENDING |
| No aparece error Base UI en consola | Sin `nativeButton` warning en DevTools | PENDING |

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
| — | — | PENDING | Primer piloto pendiente |

---

## Post-piloto: próximos pasos

Si el piloto A→G pasa → continuar con:

- **PROMPT 2** — Fase H: Banco de preguntas + biblioteca de recursos
- Recolectar feedback del docente piloto
- Preparar versión `v0.1.1-pilot` con correcciones menores
