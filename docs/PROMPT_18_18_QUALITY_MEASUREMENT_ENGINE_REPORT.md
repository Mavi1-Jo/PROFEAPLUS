# PROMPT 18.18 — Quality Measurement Engine + rúbricas por operación

## 1. Objetivo
Implementar un Quality Measurement Engine determinístico para el AI Orchestrator que permita evaluar la calidad, formato, seguridad y alineación pedagógica de las salidas generadas, calculando un `finalQualityScore` en función de rúbricas predefinidas y configurando decisiones accionables (accept, revise, block).

## 2. Estado base
El Orchestrator contaba con el Provider/Model Registry y Tier Policy Engine, pero no disponía de ningún mecanismo estructurado para evaluar si el output generado cumplía un nivel mínimo de calidad antes de considerarse exitoso o apto para retorno.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-orchestration/quality-rubrics.ts` | Almacena las configuraciones de rúbricas para cada `AiOperationKey`. |
| `src/lib/ai-orchestration/quality-evaluator.ts` | Motor de evaluación local, con heurísticas de scoring (PII, tono, formato) y normalización. |
| `src/lib/ai-orchestration/quality-evaluator.test.ts` | Batería de 32 tests verificando reglas, normalización, y cálculos de score. |
| `docs/PROMPT_18_18_QUALITY_MEASUREMENT_ENGINE_REPORT.md` | Este reporte documentando el hito 18.18. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/lib/ai-orchestration/types.ts` | Se agregó `AiQualityScores`, decisiones de calidad y definiciones de señales requeridas. |
| `src/lib/ai-orchestration/index.ts` | Exportación de los nuevos submódulos (`quality-rubrics`, `quality-evaluator`). |
| `docs/CURRENT_PROJECT_STATUS.md` | Registro de completitud de 18.18. |

## 5. Quality Measurement Engine
Es un motor puramente local, tipado y testeable. No consume API Keys, no consulta bases de datos ni servicios externos. Transforma un input texto junto a metadata de ejecución en un conjunto de métricas de calidad normalizadas (0 a 100) y toma una decisión automatizada (block, revise, accept_with_warnings, accept).

## 6. Rúbricas por operación
Cada operación de IA soporta las siguientes configuraciones de rúbrica:
- `minimumFinalQualityScore`: Score debajo del cual un warning o fallback es ideal.
- `blockBelowSafetyScore`: Si la seguridad cae bajo este umbral, se impone un `block`.
- `reviseBelowFinalQualityScore`: Si la calidad general cae bajo esto, se impone un `revise` automático.
- `weights`: Distribución porcentual que suma 100 de impacto sobre el puntaje final.
- `requiredSignals`: Elementos mínimos necesarios (e.g. revisión docente).

## 7. Scores implementados
| Score | Rango | Interpretación |
|---|---:|---|
| structureScore | 0..100 | Calidad estructural (largo, formato de bloques, viñetas). |
| formatScore | 0..100 | Validez de formato (ej. roturas en JSON, placeholders "null"). |
| pedagogicalScore | 0..100 | Pertinencia educativa, vocabulario formativo. |
| safetyScore | 0..100 | Conservador ante PII/datos sensibles (ej. RUT, teléfonos). |
| toneScore | 0..100 | Detecta tono acusatorio, insultos o juicios no profesionales. |
| hallucinationRisk | 0..100 | Términos absolutos sin evidencia (riesgo alto resta calidad final). |
| teacherAcceptanceScore | 0..100 | Basado en señales de interacción docente post-generación. |
| latencyScore | 0..100 | Premia baja latencia (rápido = mayor puntaje). |
| costEfficiencyScore | 0..100 | Premia eficiencia en costo según el tier (free = exige ultra low cost). |
| finalQualityScore | 0..100 | Puntaje compuesto calculado mediante ponderación `weights`. |

## 8. Ponderaciones por módulo
| Módulo | Mayor peso | Motivo |
|---|---|---|
| Planificación | pedagogicalScore (35) | Debe alinearse rigurosamente con objetivos y currículum. |
| Reportes | safetyScore (35) | Al tratar sobre estudiantes individuales, seguridad/privacidad es prioritario. |
| Mensajes | safetyScore (35) | Comunicaciones a apoderados no deben filtrar datos cruzados. |
| Evaluaciones | pedagogicalScore (30) | Deben medir lo correcto estructuradamente. |
| Weekly Summary | safetyScore (30) | Consolidación masiva acarrea riesgo de mezclar datos sensibles de curso. |
| Reforzamiento | pedagogicalScore (35) | Dirigido a rectificar déficit educativo puntual. |
| Documentos inst. | safetyScore (30) | Requiere formalidad y tono institucional impecable sin opiniones ligeras. |

## 9. Required signals por operación
| Operation key | Required signals |
|---|---|
| reports.generate | `has_teacher_review_notice`, `has_professional_tone`, `has_safe_student_references`, `has_required_structure` |
| messages.generate | `has_teacher_review_notice`, `has_professional_tone`, `has_safe_student_references` |
| monthly_planning.* | `has_pedagogical_alignment`, `has_required_structure`, `has_teacher_review_notice` |
| test_prep.* | `has_pedagogical_alignment`, `has_required_structure`, `format_valid`, `has_teacher_review_notice` |
| evaluations.* | `has_pedagogical_alignment`, `has_required_structure`, `format_valid`, `has_teacher_review_notice` |
| institutional_docs.* | `has_teacher_review_notice`, `has_professional_tone`, `has_required_structure` |

## 10. Decisiones de calidad
| Decision | Cuándo ocurre |
|---|---|
| accept | `finalQualityScore` >= umbral y no hay warnings. |
| accept_with_warnings | `finalQualityScore` >= umbral pero faltan señales no críticas o hay heurísticas de alerta leve. |
| revise | `finalQualityScore` < `reviseBelowFinalQualityScore` o faltan requiredSignals críticos. |
| block | `safetyScore` < `blockBelowSafetyScore` o salida vacía. |

## 11. Validaciones anti-configuración
| Validación | Estado |
|---|---|
| todas las operation keys tienen rúbrica | Validado OK |
| no hay rúbricas duplicadas | Validado OK |
| weights suman 100 | Validado OK |
| scores mínimos 0..100 | Validado OK |
| criteria no vacío | Validado OK |
| requiredSignals no vacío | Validado OK |
| finalQualityScore 0..100 | Validado OK |
| blockers no incluyen output completo | Validado OK |
| warnings no incluyen output completo | Validado OK |
| sin process.env | Validado OK |
| sin imports SDK IA | Validado OK |
| sin llamadas reales a modelos | Validado OK |

## 12. Qué NO se implementó
- Evaluador IA real (model-as-a-judge).
- Integración en flujos productivos.
- Server Actions de pipeline.
- Telemetría real en base de datos.
- Modificación de AI Safety Core preexistente.
- Base de datos.

## 13. Tests creados
La suite `quality-evaluator.test.ts` valida:
- Normalización min/max de scores.
- Manejo correcto de `hallucinationRisk` inverso.
- Penalización local de safety/tone ante palabras clave.
- Bloqueo correcto por thresholds de Safety.
- `revise` sugerido ante bajo final score.
- Asignación de signals heurísticas y carencias de requeridas.

## 14. No integración con módulos productivos
- `src/app/actions/*` intactas.
- `src/lib/provider-gateway.ts` intacto.
- Todo módulo funcional de Profe A+ sigue intacto, este hito aporta solo la maquinaria analítica previa a `Pipeline Runner`.

## 15. Riesgos pendientes
- Riesgo de Overblocking: Las heurísticas de tono y safety (búsqueda de strings como "flojo" o "rut") son brutas pero efectivas como barrera temprana en local. Deberán perfeccionarse en el futuro si generan falsos positivos.

## 16. Próximo paso recomendado
`18.19 — Pipeline Runner single/reviewed/validated/adaptive`
