# PROMPT 18.8C — AI Safe Payload builder

## 1. Objetivo
Crear una librería *aislada* y *reutilizable* (`src/lib/ai-safety/ai-safe-payload.ts`) capaz de transformar un contexto interno amplio (potencialmente riesgoso) en un payload estrictamente seguro para la IA, apoyándose en los alias seguros creados en la fase 18.8B.

## 2. Alcance
- Definición de tipos restrictivos (`AiSafePayload`, `AiSafePedagogicalContext`).
- Funciones puras para sanitizar, ensamblar y serializar contextos sin llamadas reales al SDK de Gemini ni integraciones funcionales con las Server Actions (que sucederán en prompts posteriores).

## 3. Archivos creados
- `src/lib/ai-safety/ai-safe-payload.ts`: Contiene la lógica principal del builder, el serializador y el validador estricto.
- `src/lib/ai-safety/ai-safe-payload.test.ts`: Pruebas ejecutables localmente con `tsx`.
- `docs/PROMPT_18_8C_AI_SAFE_PAYLOAD_REPORT.md`: Este documento.

## 4. Archivos modificados
- `docs/CURRENT_PROJECT_STATUS.md`: Se registró el hito.

## 5. API creada
| Función/tipo | Propósito |
|---|---|
| `AiSafePayload` | Tipo estricto que modela la única forma válida de enviar datos de un estudiante o grupo a Gemini. |
| `sanitizePedagogicalText` | Corta strings a longitudes razonables (2000 chars) y colapsa espacios en blanco. |
| `buildAiSafePayload` | Ensambla el payload de manera controlada, excluyendo por diseño `studentId` o nombres, inyectando instrucciones base y forzando revisión manual. Rechaza el nivel `red`. |
| `serializeAiSafePayloadForPrompt` | Convierte el objeto de payload seguro a texto plano formateado, listo para inyectarse como prefijo o sufijo en la instrucción (prompt) principal a la IA. |
| `assertAiSafePayloadHasNoTeacherOnlyFields` | Validador defensivo en profundidad (recursivo) para uso en tests y guards futuros; arroja un error letal si detecta claves como `rut`, `diagnosis`, `email`, `studentId`, etc. |

## 6. Datos permitidos para IA
| Dato | Permitido | Motivo |
|---|---|---|
| `safeAlias` | Sí | Base de la anonimización, indispensable para dar coherencia (ej. "Estudiante 4B-001"). |
| `subject`, `gradeLevel` | Sí | Indispensable para adecuar el registro pedagógico de la sugerencia (contexto de materia). |
| `observedLearningNeed`, `pedagogicalGoal` | Sí | Constituye el núcleo de la asistencia de la IA (el "qué necesita" y "para qué"). |

## 7. Datos excluidos de IA
| Dato | Excluido | Motivo |
|---|---|---|
| `teacherDisplayName`, `nombre`, `rut` | SÍ | Previene violaciones a políticas de privacidad e inyección de PII (identidad de estudiante o apoderados). |
| `studentId`, `userId`, `courseId` | SÍ | Metadata interna que la IA no necesita para tareas semánticas/pedagógicas. |
| `diagnosis`, `health`, `salud` | SÍ | Riesgo médico. La plataforma asiste pedagógicamente, no clínicamente. |

## 8. Ejemplo de payload seguro
**Vista del profesor**: Trabaja sobre *Juan Pérez*, con diagnóstico TDAH, y le escribe un refuerzo de inferencias simples para *Lenguaje*.
**Payload IA** generado por el builder:
```json
{
  "student": {
    "safeAlias": "Estudiante 4B-001",
    "courseLabel": "4B"
  },
  "pedagogicalContext": {
    "subject": "Lenguaje",
    "observedLearningNeed": "dificultad para inferencias simples"
  },
  "safetyLevel": "yellow",
  "safetyInstructions": [
    "Usar la información solo para generar apoyo pedagógico.",
    "No emitir diagnósticos clínicos, psicológicos ni psicopedagógicos.",
    "No tomar decisiones finales sobre calificaciones, promoción, repitencia, sanciones o derivaciones.",
    "No crear rankings de riesgo, conducta o potencial de estudiantes.",
    "Usar lenguaje respetuoso, observable, pedagógico y no estigmatizante.",
    "Entregar sugerencias para revisión y adaptación docente."
  ],
  "teacherReviewRequired": true
}
```

## 9. Ejemplo de serialización para prompt
La salida de `serializeAiSafePayloadForPrompt()` será textualmente:
```
Contexto seguro para IA:
- Estudiante: Estudiante 4B-001
- Curso: 4B
- Asignatura: Lenguaje
- Necesidad pedagógica observable: dificultad para inferencias simples

Instrucciones de seguridad:
- Usar la información solo para generar apoyo pedagógico.
- No emitir diagnósticos clínicos, psicológicos ni psicopedagógicos.
- No tomar decisiones finales sobre calificaciones, promoción, repitencia, sanciones o derivaciones.
- No crear rankings de riesgo, conducta o potencial de estudiantes.
- Usar lenguaje respetuoso, observable, pedagógico y no estigmatizante.
- Entregar sugerencias para revisión y adaptación docente.

Nota: Este resultado será revisado y adaptado por el docente.
```

## 10. Relación con Student Identity Firewall
El builder depende directamente del Firewall (prompt 18.8B). El builder asume que recibe un `StudentAliasRecord` que ya fue generado de forma determinística en memoria, y se dedica exclusivamente a ensamblar el contexto alrededor de ese alias, protegiendo las demás facetas del registro.

## 11. Qué NO se integró todavía
- Integración real con `generateContent` o `@langchain/google-genai`.
- Integración en server actions como `report.ts` o `reinforcement.ts`.
- Módulos de filtrado "rojo" pre-generación (UI semáforo).

## 12. Pruebas/verificación
Pruebas ejecutadas con `npx tsx src/lib/ai-safety/ai-safe-payload.test.ts`. 
Se cubrieron las reglas de bloqueo sobre nivel "red", el filtrado de propiedades exclusivas del profesor, y la detección recursiva del guard anti-leak. El build y compilación en TS se mantiene al 100% (0 errores).

## 13. Riesgos pendientes
Existen escenarios donde el docente puede escribir texto sensible dentro del campo "Necesidad pedagógica observable" (ej. tipear *"el estudiante Pedro es TEA"* manualmente en el input). El builder actual sanitiza la longitud y espacios, pero **no** escanea el texto libre buscando identificadores. Ese escaneo semántico se debe abordar en la fase de **Data Safety Check local (Prompt 18.10)**.

## 14. Próximo paso recomendado
Ejecutar el **PROMPT 18.8D — Integrar en un módulo piloto**, seleccionando preferentemente el módulo de *Reports* o *Reinforcement*, con el objetivo de engranar por primera vez estas dos capas (Student Alias Firewall y AI Safe Payload Builder) en el ecosistema real.
