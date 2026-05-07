# PROFEA — Tablero de priorización post-piloto

**Versión:** v0.1.0-pilot → v0.2.0  
**Fecha de creación:** 2026-05-07  
**Estado:** Plantilla — completar con datos reales post-sesiones piloto

---

## 1. Objetivo del tablero

Transformar el feedback de docentes piloto en decisiones de producto priorizadas y accionables.

El tablero responde tres preguntas:

1. **¿Qué está roto o bloquea adopción?** → Corregir antes de ampliar piloto (P0).
2. **¿Qué reduce valor percibido o genera fricción importante?** → Corregir en v0.2.0 (P1).
3. **¿Qué mejoraría la experiencia sin ser urgente?** → Planificar (P2/P3).

**No inventar hallazgos.** Cada fila debe tener evidencia de una sesión real (formulario, observación directa, comentario textual).

---

## 2. Fuentes de información

| Fuente | Archivo de origen | Qué aporta |
|--------|------------------|------------|
| Formulario de feedback docente | `docs/PILOT_FEEDBACK_FORM.md` | Escalas 1–5, módulos, fricciones, interés |
| Checklist de observación | `docs/PILOT_OBSERVATION_CHECKLIST.md` | Reacciones en tiempo real, señales, objeciones |
| Frases literales del docente | Checklist sección "citas textuales" | Evidencia cualitativa directa |
| Errores técnicos reportados | `https://profeaplus.vercel.app/app/diagnostico` | Bugs en producción |
| Preguntas frecuentes repetidas | Múltiples sesiones | Patrón de confusión sistemático |
| Health check post-sesión | `/app/diagnostico` | Estado de servicios en producción |

---

## 3. Categorías de hallazgos

| Categoría | Código | Descripción | Ejemplo típico |
|-----------|--------|-------------|----------------|
| Error técnico | `bug` | Comportamiento roto, error de sistema, fallo en función | Botón DOCX no descarga |
| Fricción UX | `ux_friction` | Confusión en navegación, copy poco claro, flujo no intuitivo | No entiende dónde crear curso primero |
| Brecha pedagógica | `pedagogical_gap` | Módulo no responde bien al trabajo real del docente | Informe no incluye contexto del curso |
| Confianza y privacidad | `trust_privacy` | Duda sobre la IA, miedo a ingresar datos de estudiantes | "¿Quién ve los datos de mis alumnos?" |
| Comercial | `commercial` | Precio, decisión institucional, acceso del colegio | "¿Tendría que pagarlo el colegio?" |
| Feature request | `feature_request` | Funcionalidad nueva solicitada | "¿Puedo exportar a PDF también?" |
| Necesidad de capacitación | `training_need` | Tutorial, guía, acompañamiento inicial | "Me perdí, necesito ver cómo funciona paso a paso" |
| Performance | `performance` | Lentitud, carga, errores de red | Demo tarda más de 10 segundos en cargar |
| Calidad de contenido IA | `content_quality` | Texto generado impreciso, genérico o fuera de contexto | Informe usa lenguaje demasiado formal |
| Integración | `integration` | Solicitud de integrarse con sistema externo | "¿Se conecta con Sige?" |

---

## 4. Escala de severidad (1–5)

| Valor | Etiqueta | Descripción |
|-------|----------|-------------|
| 1 | Menor | Mejora cosmética — no afecta uso |
| 2 | Baja | Incomoda pero no bloquea el flujo |
| 3 | Media | Reduce valor percibido o aumenta fricción notable |
| 4 | Alta | Impide uso efectivo de un módulo importante |
| 5 | Crítica | Bloquea el piloto, genera riesgo de privacidad o destruye confianza |

---

## 5. Escala de frecuencia (1–5)

| Valor | Etiqueta | Descripción |
|-------|----------|-------------|
| 1 | Aislado | Aparece en 1 participante de 5 |
| 2 | Recurrente | Aparece en 2 participantes |
| 3 | Patrón | Aparece en 3 participantes o en múltiples perfiles |
| 4 | Mayoritario | Aparece en 4 de 5 participantes |
| 5 | Universal | Aparece siempre o es transversal a todos los perfiles |

---

## 6. Escala de impacto en adopción (1–5)

| Valor | Etiqueta | Descripción |
|-------|----------|-------------|
| 1 | Sin impacto | No afecta la decisión de adoptar |
| 2 | Percepción menor | Genera incomodidad pero no detiene adopción |
| 3 | Retrasa adopción | Puede postergar que el docente empiece a usarlo |
| 4 | Impide uso | Puede impedir que el docente adopte PROFEA |
| 5 | Bloquea piloto | Puede impedir que el colegio o institución acepte el piloto |

---

## 7. Fórmula de prioridad

```
priority_score = (severidad × 0.45) + (frecuencia × 0.25) + (impacto_adopcion × 0.30)
```

| Score | Prioridad | Acción |
|-------|-----------|--------|
| 4.20 – 5.00 | **P0** | Corregir antes de ampliar piloto |
| 3.40 – 4.19 | **P1** | Corregir en v0.2.0 |
| 2.50 – 3.39 | **P2** | Planificar para v0.2.x |
| 1.00 – 2.49 | **P3** | Backlog futuro |

**Ejemplo de cálculo:**
- Severidad: 4 | Frecuencia: 3 | Impacto adopción: 4
- Score = (4 × 0.45) + (3 × 0.25) + (4 × 0.30) = 1.80 + 0.75 + 1.20 = **3.75 → P1**

---

## 8. Matriz principal — Google Sheets-ready

Columnas para importar en Google Sheets (una fila por hallazgo):

| Columna | Tipo | Descripción |
|---------|------|-------------|
| `id` | Texto | Código único: `H-001`, `H-002`, etc. |
| `fecha` | Fecha | Fecha de la sesión donde se detectó |
| `fuente` | Texto | `formulario` / `observacion` / `frase_literal` / `bug_tecnico` |
| `participante_alias` | Texto | Alias del docente (nunca nombre real) |
| `rol` | Texto | Docente / UTP / Director / Aliado |
| `modulo` | Texto | Nombre del módulo afectado |
| `categoria` | Texto | Código de categoría (ver sección 3) |
| `hallazgo` | Texto | Descripción breve del problema |
| `evidencia_textual` | Texto | Cita literal o descripción de la observación |
| `severidad` | Número 1–5 | Según escala sección 4 |
| `frecuencia` | Número 1–5 | Según escala sección 5 |
| `impacto_adopcion` | Número 1–5 | Según escala sección 6 |
| `priority_score` | Número | Calculado con fórmula sección 7 |
| `prioridad` | Texto | P0 / P1 / P2 / P3 |
| `esfuerzo` | Texto | Bajo / Medio / Alto |
| `accion_recomendada` | Texto | Qué hacer concretamente |
| `owner` | Texto | Responsable (vacío si solo hay 1 persona) |
| `estado` | Texto | Pendiente / En progreso / Resuelto / Descartado |
| `version_objetivo` | Texto | v0.2.0 / v0.2.x / Backlog |
| `notas` | Texto | Contexto adicional |

---

## 9. Filas de ejemplo — FICTICIAS (no son datos reales)

> ⚠️ Las siguientes filas son ejemplos ficticios para ilustrar el uso del tablero. No representan feedback real de ningún docente.

| id | fecha | fuente | participante_alias | rol | modulo | categoria | hallazgo | evidencia_textual | severidad | frecuencia | impacto_adopcion | priority_score | prioridad | esfuerzo | accion_recomendada |
|----|-------|--------|--------------------|-----|--------|-----------|----------|-------------------|-----------|------------|-----------------|----------------|-----------|----------|--------------------|
| EJEMPLO-001 | 2026-05-XX | observacion | Docente-A | Docente | Informes | ux_friction | El docente no encuentra cómo volver al listado de informes después de generar uno | "Generé el informe pero no sé cómo ver los que ya tenía" | 3 | 3 | 3 | 3.00 | P2 | Bajo | Agregar breadcrumb o botón "Ver historial" visible post-generación |
| EJEMPLO-002 | 2026-05-XX | frase_literal | Docente-B | Docente | Demo piloto | trust_privacy | Docente expresa miedo de ingresar datos reales de alumnos | "¿Los nombres de mis alumnos quedan guardados en algún servidor?" | 4 | 3 | 4 | 3.75 | P1 | Medio | Mejorar onboarding de privacidad con explicación de pseudonimización antes del primer ingreso de estudiante |
| EJEMPLO-003 | 2026-05-XX | formulario | UTP-A | UTP | Documentos institucionales | pedagogical_gap | UTP no entiende qué tipo de documento puede generar vs. cuál debe redactar manualmente | Puntuó "claridad del módulo" 2/5 | 4 | 2 | 4 | 3.50 | P1 | Medio | Agregar ejemplos de documentos por tipo con descripción clara del caso de uso |
| EJEMPLO-004 | 2026-05-XX | bug_tecnico | Docente-C | Docente | Exportación DOCX | bug | El botón DOCX no aparece en historial de informes en Safari | Error reportado en producción Safari 17 | 4 | 1 | 3 | 3.25 | P2 | Medio | Revisar compatibilidad de Link component con Safari — probar con `<a>` nativo |
| EJEMPLO-005 | 2026-05-XX | observacion | Docente-D | Docente | Flujo general | training_need | El docente no sabe por dónde empezar sin el guion | "¿Qué hago primero cuando entro?" — sin guion se paralizó | 3 | 4 | 4 | 3.55 | P1 | Alto | Fortalecer onboarding del dashboard — checklist más visible o tour guiado |

---

## 10. Vista por categoría

Usar esta tabla para consolidar hallazgos por categoría después de 3+ sesiones:

| Categoría | # Hallazgos | Score promedio | Prioridad dominante | Módulo más afectado |
|-----------|-------------|---------------|--------------------|--------------------|
| `bug` | | | | |
| `ux_friction` | | | | |
| `pedagogical_gap` | | | | |
| `trust_privacy` | | | | |
| `commercial` | | | | |
| `feature_request` | | | | |
| `training_need` | | | | |
| `performance` | | | | |
| `content_quality` | | | | |
| `integration` | | | | |

---

## 11. Vista por módulo

| Módulo | # Hallazgos | Categoría dominante | Score máximo | Prioridad crítica | Acción principal |
|--------|-------------|--------------------|--------------|--------------------|-----------------|
| Demo piloto | | | | | |
| Informes | | | | | |
| Evaluaciones | | | | | |
| Alertas y pendientes | | | | | |
| Reforzamiento | | | | | |
| Revisión pedagógica | | | | | |
| Documentos institucionales | | | | | |
| Banco de preguntas | | | | | |
| Recursos pedagógicos | | | | | |
| Exportación DOCX | | | | | |
| Onboarding / Dashboard | | | | | |
| Auth (login/signup) | | | | | |

---

## 12. Criterios de decisión

### Para corregir en P0 (antes de ampliar piloto):

- Severity = 5 (bloqueo o riesgo de privacidad), O
- priority_score ≥ 4.20, O
- Frecuencia = 5 (aparece en todos los participantes), O
- Categoría `bug` con impacto_adopcion ≥ 4, O
- Categoría `trust_privacy` con severidad ≥ 4

### Para incluir en P1 (v0.2.0):

- priority_score entre 3.40 y 4.19, Y
- El esfuerzo es Bajo o Medio, Y
- No requiere nueva infraestructura ni nueva migración de DB

### Para incluir en P2 (v0.2.x):

- priority_score entre 2.50 y 3.39, O
- Requiere diseño más profundo, O
- Es una feature_request sin evidencia de bloqueo

### Para mover a P3 (backlog):

- priority_score < 2.50, O
- Aparece en solo 1 participante y no es bug crítico, O
- Es una integración compleja sin evidencia de necesidad inmediata

---

## 13. Próxima acción recomendada

1. Completar las sesiones de piloto (ver `docs/PILOT_EXECUTION_PLAN.md`).
2. Por cada sesión, agregar filas al CSV (`docs/pilot_prioritization_board.csv`).
3. Calcular `priority_score` con la fórmula de sección 7.
4. Completar las vistas por categoría y módulo (secciones 10 y 11).
5. Aplicar criterios de decisión (sección 12).
6. Trasladar P0 y P1 al backlog (`docs/BACKLOG_v0.2.0_TEMPLATE.md`).
7. Redactar reporte ejecutivo (`docs/PILOT_RESULTS_REPORT_TEMPLATE.md`).
