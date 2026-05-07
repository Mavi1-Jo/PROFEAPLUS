# PROFEA — Guía de análisis de feedback piloto

**Versión:** v0.1.0-pilot  
**Fecha de creación:** 2026-05-07  
**Uso:** Después de cada sesión piloto, para transformar respuestas en hallazgos accionables

---

## Introducción

El feedback docente llega en tres formatos:

1. **Formulario** (`docs/PILOT_FEEDBACK_FORM.md`) — respuestas estructuradas, escalas y texto libre.
2. **Observación directa** (`docs/PILOT_OBSERVATION_CHECKLIST.md`) — comportamiento durante la demo.
3. **Citas literales** — frases textuales capturadas en el momento.

Esta guía explica cómo procesar cada formato y convertirlo en filas del tablero de priorización (`docs/PILOT_PRIORITIZATION_BOARD.md`).

---

## Paso 1 — Limpiar respuestas del formulario

Antes de analizar, hacer esta limpieza en Google Sheets:

1. **Exportar respuestas** desde Google Forms → Google Sheets.
2. **Renombrar columnas** usando los nombres del CSV (`docs/pilot_prioritization_board.csv`).
3. **Eliminar respuestas de prueba** — buscar alias de participante "test", "prueba" o similares.
4. **Normalizar texto libre** — no editar el contenido, solo ajustar mayúsculas/espacios si el campo quedó vacío por error.
5. **Verificar que ningún campo contenga nombres reales de estudiantes** — si aparece, reemplazar por alias antes de compartir el análisis.
6. **Calcular promedios** en columnas de escalas con `=AVERAGE()` en Google Sheets.

---

## Paso 2 — Clasificar preguntas abiertas

Para cada respuesta de texto libre (preguntas 7, 8, 18, 24, 25, 29, 30 del formulario):

1. Leer la respuesta completa.
2. Identificar el módulo al que hace referencia (si no es claro, clasificar como "general").
3. Asignar una categoría del tablero (bug / ux_friction / pedagogical_gap / trust_privacy / commercial / feature_request / training_need / performance / content_quality / integration).
4. Redactar el hallazgo en una frase clara y neutral.
5. Copiar la evidencia textual (cita literal entre comillas).

**Regla:** Una respuesta puede generar más de un hallazgo si contiene problemas distintos.

---

## Paso 3 — Calcular promedios por métrica

En Google Sheets, calcular:

| Métrica | Preguntas del formulario | Fórmula |
|---------|------------------------|---------|
| Comprensión promedio | P6 | `=AVERAGE(F2:F[N])` |
| Valor general promedio | P9 | `=AVERAGE(I2:I[N])` |
| Ahorro de tiempo promedio | P10 | `=AVERAGE(J2:J[N])` |
| Utilidad seguimiento promedio | P11 | `=AVERAGE(K2:K[N])` |
| Utilidad informes promedio | P12 | `=AVERAGE(L2:L[N])` |
| Utilidad reforzamiento promedio | P13 | `=AVERAGE(M2:M[N])` |
| Utilidad documentos UTP promedio | P14 | `=AVERAGE(N2:N[N])` |
| Confianza borradores IA promedio | P19 | `=AVERAGE(S2:S[N])` |
| Claridad revisión docente promedio | P20 | `=AVERAGE(T2:T[N])` |
| Interés en piloto (% Sí + Tal vez) | P28 | `=COUNTIF(AB2:AB[N],"Sí*") + COUNTIF(AB2:AB[N],"Tal vez*")` / N |

---

## Paso 4 — Identificar frases clave

Buscar en las respuestas de texto libre patrones repetidos:

1. Copiar todas las respuestas de preguntas abiertas en una columna auxiliar.
2. Leer de corrido — subrayar o marcar en color las frases que se repiten.
3. Crear una lista de "temas emergentes": frases o conceptos que aparecen en más de 1 participante.
4. Cada tema emergente = potencial hallazgo de frecuencia ≥ 2.

**Señales de alta frecuencia a buscar:**
- Cualquier mención a "privacidad", "datos", "alumnos"
- Cualquier mención a "no entendí", "me perdí", "no sé cómo"
- Cualquier mención a "precio", "costo", "colegio"
- Cualquier mención a "diagnóstico", "reemplaza", "automático"

---

## Paso 5 — Detectar objeciones repetidas

Una objeción = frase que expresa resistencia, miedo, duda o rechazo.

Proceso:

1. Revisar el checklist de observación (sección "señales de riesgo").
2. Revisar las respuestas a P23 (¿qué te impediría usar PROFEA?).
3. Revisar P24 (¿qué parte se ve más difícil?).
4. Agrupar objeciones similares bajo un mismo hallazgo.
5. Asignar frecuencia según cuántas personas la expresaron.

**Objeciones comunes a anticipar:**

| Objeción | Categoría probable |
|----------|------------------|
| Miedo a poner datos reales de alumnos | `trust_privacy` |
| No sé por dónde empezar | `training_need` |
| ¿El colegio lo tiene que aprobar? | `commercial` |
| La IA puede equivocarse | `trust_privacy` |
| No veo diferencia con ChatGPT | `pedagogical_gap` |
| Es muy complejo para aprenderlo solo | `training_need` |

---

## Paso 6 — Convertir un comentario en hallazgo

Proceso de 4 pasos:

1. **Leer** el comentario completo.
2. **Sintetizar** el problema en una frase: *"El docente [no puede / no entiende / no confía en] [X]"*.
3. **Asignar categoría** (ver sección 3 del tablero).
4. **Asignar severidad** (¿cuánto daño hace al producto si no se resuelve?).

### Ejemplos ficticios

> ⚠️ Los siguientes ejemplos son ficticios para ilustrar el proceso. No son feedback real de ningún docente.

| Comentario docente | Categoría | Hallazgo | Severidad | Acción sugerida |
|--------------------|-----------|----------|-----------|-----------------|
| "Me gustó, pero me da miedo poner nombres reales de alumnos" | `trust_privacy` | Falta reforzar explicación de privacidad antes del primer ingreso de estudiante | 4 | Mejorar mensaje de onboarding de privacidad y mostrar pseudonimización en el primer paso de creación de curso |
| "No entendí si los informes quedan guardados o se borran" | `ux_friction` | Copy en módulo de informes no explica persistencia del documento generado | 3 | Agregar texto explícito "El informe se guarda en tu historial" después de generar |
| "Sería mejor si pudiera conectarse con el libro de clases" | `integration` | Solicitud de integración con sistema externo (libro de clases) | 2 | Registrar como feature_request — no implementar hasta tener más evidencia |
| "Traté de descargar el Word pero no apareció el botón" | `bug` | Botón DOCX no visible en historial (posible error de render o permisos) | 4 | Reproducir en producción — verificar si es específico de un módulo, navegador o estado de la cuenta |
| "Me confundí entre Alertas y Pendientes, parecen lo mismo" | `ux_friction` | Distinción entre módulo Alertas y Pendientes no es clara para el docente | 3 | Mejorar descripción breve de cada módulo en el sidebar o en el empty state |
| "¿Por cuánto tiempo es gratis?" | `commercial` | Docente tiene dudas sobre el modelo de precios post-piloto | 2 | Preparar respuesta estándar para la FAQ del guion; evaluar comunicar plan de precios en v0.2.0 |

---

## Paso 7 — Asignar severidad, frecuencia e impacto

### Severidad — preguntas guía:
- ¿El docente puede seguir usando PROFEA con este problema? (No → 4–5)
- ¿Hay riesgo de privacidad o pérdida de confianza? (Sí → 5)
- ¿Es cosmético o funcional? (Cosmético → 1–2, Funcional → 3–5)

### Frecuencia — preguntas guía:
- ¿Cuántas sesiones de las realizadas lo mencionaron?
- 1 sesión = 1, 2 sesiones = 2, etc.
- Si es un comentario transversal que aparece de distintas formas = 4–5

### Impacto en adopción — preguntas guía:
- ¿Un docente que tiene este problema dejaría de usar PROFEA? (Sí → 4–5)
- ¿Un director o UTP rechazaría el piloto por esto? (Sí → 5)
- ¿Es incomodidad menor sin consecuencias en la decisión? (Sí → 1–2)

---

## Paso 8 — Evitar sesgos comunes

| Sesgo | Cómo evitarlo |
|-------|--------------|
| **Sesgo de confirmación** — solo recordar lo que ya esperabas | Registrar TODOS los hallazgos, incluso los que contradicen la hipótesis |
| **Sesgo del participante educado** — docente dice "me gustó" para no ofender | Prestar atención a comportamiento real (se perdió, preguntó, se quedó callado) — no solo a lo que dice |
| **Sobréponderación de una voz** — dar más peso a quien habló más | Cada hallazgo pesa 1 por participante — no por volumen de palabras |
| **Generalizar con pocos datos** — "todos los docentes piensan X" con 2 personas | No sacar conclusiones de frecuencia alta con menos de 3 participantes |
| **Ignorar lo positivo** — solo registrar fricciones | Registrar también lo que funcionó bien — ayuda a protegerlo en v0.2.0 |

---

## Paso 9 — Decidir P0 / P1 / P2

Aplicar la fórmula del tablero:

```
priority_score = (severidad × 0.45) + (frecuencia × 0.25) + (impacto_adopcion × 0.30)
```

Luego aplicar los criterios adicionales:

- Si es un `bug` con severidad ≥ 4 → P0 automático aunque el score no llegue.
- Si es `trust_privacy` con severidad ≥ 4 → P0 automático.
- Si es `feature_request` → máximo P2, salvo que bloquee completamente un flujo crítico.
- Si es `integration` → máximo P3 (no hacer todavía).

---

## Paso 10 — Cerrar con acciones concretas

Cada hallazgo P0 y P1 debe terminar con una acción redactada en formato:

> **[Verbo]** + **[qué cambiar]** + **[dónde]** + **[resultado esperado]**

Ejemplos:

- "Agregar texto de pseudonimización en el paso 1 del wizard de curso para reducir miedo a ingresar datos reales."
- "Rediseñar el empty state del módulo Informes con instrucción paso a paso para que el docente sepa qué hacer primero."
- "Corregir render del botón DOCX en Safari 17 en `src/app/app/informes/page.tsx` para que todos los navegadores puedan descargar."

**Una acción vaga no es accionable:** ❌ "Mejorar la experiencia de informes" → ✅ "Agregar botón 'Ver historial' después de generar un informe en `/app/app/informes/page.tsx`"

---

## Resumen del proceso completo

```
Formulario + Observaciones
         ↓
Paso 1: Limpiar y exportar
         ↓
Paso 2: Clasificar texto libre
         ↓
Paso 3: Calcular promedios
         ↓
Paso 4: Identificar frases clave
         ↓
Paso 5: Detectar objeciones repetidas
         ↓
Paso 6: Convertir comentario en hallazgo
         ↓
Paso 7: Asignar severidad / frecuencia / impacto
         ↓
Paso 8: Verificar sesgos
         ↓
Paso 9: Calcular priority_score → P0/P1/P2/P3
         ↓
Paso 10: Redactar acción concreta
         ↓
Cargar en docs/pilot_prioritization_board.csv
         ↓
Trasladar P0/P1 a docs/BACKLOG_v0.2.0_TEMPLATE.md
         ↓
Redactar docs/PILOT_RESULTS_REPORT_TEMPLATE.md
```
