# PROFEA — Checklist Manual de Piloto
## v0.1.0-pilot-rc1

**Propósito:** Validar la cadena completa A→G desde la UI antes del piloto con docentes reales.  
**Tiempo estimado:** 20–30 minutos.  
**Requisito previo:** Tener una cuenta de docente creada y sesión activa.

---

## BLOQUE 1 — Configuración inicial

### Paso 1 — Crear curso
- [ ] Ir a `/app/cursos`
- [ ] Pulsar "Crear curso"
- [ ] Nombre: **4°B** | Nivel: **4to Básico** (o equivalente)
- [ ] Confirmar que aparece en la lista

### Paso 2 — Crear alumna Anita
- [ ] Entrar al curso 4°B
- [ ] Pulsar "Agregar alumno"
- [ ] Nombre: **Anita** | Apellido: **García**
- [ ] Confirmar que aparece en la lista del curso

### Paso 3 — Crear alumno Juan
- [ ] En el mismo curso 4°B
- [ ] Pulsar "Agregar alumno"
- [ ] Nombre: **Juan** | Apellido: **Pérez**
- [ ] Confirmar que aparece en la lista

---

## BLOQUE 2 — Evaluación

### Paso 4 — Crear evaluación
- [ ] Ir a `/app/evaluaciones`
- [ ] Pulsar "Crear evaluación"
- [ ] Título: **Prueba 2 Matemática**
- [ ] Asociar al curso **4°B**
- [ ] Confirmar que aparece en la lista de evaluaciones

### Paso 5 — Verificar roster automático
- [ ] Entrar a la evaluación (detalle)
- [ ] Confirmar que **Anita García** y **Juan Pérez** aparecen en el roster
- [ ] Ambos deben tener `attendance_status = expected`

### Paso 6 — Marcar Anita ausente
- [ ] En el roster de la evaluación
- [ ] Cambiar el estado de asistencia de Anita a **Ausente**
- [ ] Confirmar que el estado se guarda (sin recargar la página debería actualizarse)

### Paso 7 — Sincronizar submissions y gradebook
- [ ] En la misma página de la evaluación
- [ ] Pulsar el botón de sincronización de submissions/gradebook
- [ ] Confirmar que se crean filas para ambos alumnos

### Paso 8 — Marcar Juan entregado sin nota
- [ ] En la sección de submissions
- [ ] Cambiar el `submission_status` de Juan a **Submitted** (entregado)
- [ ] Dejar la nota en blanco (sin ingresar nota)
- [ ] Confirmar que el `grading_status` queda como pendiente

---

## BLOQUE 3 — Motor de alertas

### Paso 9 — Ejecutar detección de alertas
- [ ] En la página de la evaluación → sección "Motor de alertas"
- [ ] Pulsar **"Detectar alertas"**
- [ ] Esperar resultado (debería indicar alertas creadas)

### Paso 10 — Verificar alertas en /app/alertas
- [ ] Ir a `/app/alertas`
- [ ] Confirmar que existen estas alertas:
  - [ ] **Alumno ausente** para Anita García (severity: warning)
  - [ ] **Nota pendiente** para Juan Pérez (severity: warning)
  - [ ] **Evaluación incompleta** para Prueba 2 Matemática (severity: warning)
- [ ] Todas deben estar en estado **Abierta**

---

## BLOQUE 4 — Tareas docentes

### Paso 11 — Generar pendientes
- [ ] Desde `/app/alertas` → pulsar **"Generar pendientes"**
  - (o desde `/app/evaluaciones/[id]` → "Motor de alertas y pendientes")
- [ ] Esperar resultado (debería indicar tareas creadas)

### Paso 12 — Verificar tareas en /app/pendientes
- [ ] Ir a `/app/pendientes`
- [ ] Confirmar el resumen de tareas (abiertas, urgentes, alta prioridad)
- [ ] Confirmar que existen estas tareas:
  - [ ] **"Revisar ausencia en evaluación"** (para Anita)
  - [ ] **"Registrar nota pendiente"** (para Juan)
  - [ ] **"Cerrar evaluación incompleta"**

---

## BLOQUE 5 — Comunicaciones

### Paso 13 — Redactar comunicación desde tarea
- [ ] En `/app/pendientes`, localizar tarea de Anita o Juan (que tiene alumno asociado)
- [ ] Pulsar **"Redactar comunicación"**
- [ ] Esperar generación del borrador (5–20 segundos)
- [ ] Confirmar toast de éxito o "Ya existe un borrador"

### Paso 14 — Verificar borrador en /app/comunicaciones
- [ ] Ir a `/app/comunicaciones`
- [ ] Confirmar que aparece el nuevo mensaje con:
  - [ ] Badge **Origen: Pendiente** (naranja/azul)
  - [ ] Badge **Borrador** (amarillo)
  - [ ] Texto del mensaje visible (sin nombre médico ni dato sensible)
- [ ] Copiar el texto del mensaje
- [ ] Confirmar que el badge cambia a **Copiado** (morado)

---

## BLOQUE 6 — Resumen semanal

### Paso 15 — Generar resumen semanal
- [ ] Ir a `/app/resumen-semanal`
- [ ] Pulsar **"Generar resumen semanal"**
- [ ] Confirmar que el card aparece con:
  - [ ] Texto determinístico (summary_text)
  - [ ] Métricas: Alertas / Pendientes / Evaluaciones / Comunicaciones
  - [ ] Mini-stats: Alumnos ausentes / Entregas faltantes / Notas pendientes

### Paso 16 — Expandir y generar narrativa IA
- [ ] Pulsar **"Ver detalle"** en el card del resumen
- [ ] Confirmar que se muestran:
  - [ ] Sección "Logros de la semana"
  - [ ] Sección "Riesgos detectados"
  - [ ] Sección "Acciones recomendadas"
- [ ] Pulsar **"Generar narrativa con IA"**
- [ ] Esperar generación (10–30 segundos)
- [ ] Confirmar que aparece texto narrativo de 3–4 párrafos

### Paso 17 — Marcar resumen revisado
- [ ] Pulsar **"Marcar revisado"**
- [ ] Confirmar que el badge cambia de **Borrador** a **Revisado** (verde)

---

## BLOQUE 7 — Validación de aislamiento

### Paso 18 — Probar con segundo usuario
- [ ] Abrir navegador en modo incógnito (o sesión diferente)
- [ ] Crear una segunda cuenta de docente
- [ ] Iniciar sesión con la segunda cuenta
- [ ] Ir a `/app/cursos` → confirmar que NO ve el curso "4°B"
- [ ] Ir a `/app/alertas` → confirmar que NO ve las alertas del Paso 10
- [ ] Ir a `/app/pendientes` → confirmar que NO ve las tareas del Paso 12
- [ ] Ir a `/app/resumen-semanal` → confirmar que NO ve el resumen del Paso 15

---

## BLOQUE 8 — Estilo docente (recomendado antes del piloto)

### Paso 19 — Configurar perfil de estilo
- [ ] Ir a `/app/estilo`
- [ ] Completar el perfil de estilo docente (mejora calidad de comunicaciones IA)
- [ ] Confirmar que el perfil queda activo

---

## Resultado esperado del checklist

Si todos los pasos están marcados:
- El flujo completo A→G funciona end-to-end ✅
- El aislamiento de datos entre usuarios funciona ✅
- La IA solo se activa bajo demanda explícita ✅
- No hay datos sensibles visibles en la UI ✅

---

## En caso de error en algún paso

Documentar:
1. Paso donde ocurrió el error
2. Mensaje de error exacto (si hay toast o consola)
3. URL de la página
4. Acción que se intentó ejecutar

Enviar reporte a: docente.piloto@example.invalid

---

*Checklist generado: 2026-05-02 | PROFEA v0.1.0-pilot-rc1*
