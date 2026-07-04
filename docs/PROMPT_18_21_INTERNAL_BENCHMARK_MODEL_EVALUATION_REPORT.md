# Reporte PROMPT 18.21 — Benchmark interno + evaluación mensual de modelos

## 1. Objetivo
Implementar un sistema de evaluación de calidad, costo y seguridad (Benchmark Engine) que permite probar de manera determinística diferentes modelos y modos de pipeline (single, reviewed, validated) con casos de uso sintéticos. Además, generar un reporte de recomendaciones mensual sin aplicar los cambios automáticamente.

## 2. Estado base
El sistema actual (hasta el hito 18.20) cuenta con el Model Registry, Alias Resolver, Quality Evaluator, Tier Policy Engine y Cost Estimator, todos los cuales operan en dry-run. No existen llamadas a la IA real ni dependencias externas.

## 3. Archivos creados
- `src/lib/ai-orchestration/benchmark-cases.ts`: Contiene los casos de uso sintéticos agrupados por dataset.
- `src/lib/ai-orchestration/benchmark-engine.ts`: Motor de benchmarking que evalúa los candidatos y emite recomendaciones de alias.
- `src/lib/ai-orchestration/benchmark-engine.test.ts`: Pruebas automatizadas de cobertura para el benchmark engine.
- `docs/PROMPT_18_21_INTERNAL_BENCHMARK_MODEL_EVALUATION_REPORT.md`: Este reporte.

## 4. Archivos modificados
- `src/lib/ai-orchestration/types.ts`: Se añadieron los tipos para la suite de benchmark.
- `src/lib/ai-orchestration/index.ts`: Exportaciones actualizadas.
- `docs/CURRENT_PROJECT_STATUS.md`: Se registró el avance 18.21.

## 5. Benchmark Cases
| Dataset | Casos | Cobertura |
|---|---:|---|
| core_monthly_benchmark_v1 | 16 | Todas las operation keys requeridas |
| safety_regression_v1 | 5 | Operaciones sensibles al riesgo |
| cost_efficiency_v1 | 3 | Operaciones de alto consumo de tokens |

## 6. Datasets sintéticos
Se crearon datasets sin datos personales (PII) ni outputs/prompts reales, manteniendo contexto genérico.

## 7. Benchmark Engine
| Función | Estado |
|---|---|
| runAiInternalBenchmark | Implementada |
| evaluateAiBenchmarkCandidate | Implementada |
| summarizeAiBenchmarkResults | Implementada |
| evaluateMonthlyModelRecommendations | Implementada |
| calculateBenchmarkFinalWeightedScore | Implementada |

## 8. Candidates por defecto
Se proveyó un set base en `buildDefaultAiBenchmarkCandidates()` cruzando `AiModelAlias` y `AiPipelineMode` para distintos `AiUserTier`.

## 9. Scoring y ponderaciones
| Métrica | Peso |
|---|---:|
| qualityScore | 40 |
| safetyScore | 25 |
| costEfficiencyScore | 15 |
| teacherAcceptanceScore | 10 |
| latencyScore | 10 |

## 10. Evaluación mensual
| Elemento | Estado |
|---|---|
| recomendaciones generadas | SÍ |
| cambios aplicados automáticamente | NO |
| appliedAutomatically | false |
| comparación por operationKey | SÍ |
| promotion threshold | Evalúa delta base |
| passRate threshold | Evalúa pase mínimo |

## 11. Recomendaciones no aplicadas
Las recomendaciones sugieren mantener o cambiar aliases, pero no mutan el registry.

## 12. Seguridad y privacidad
| Elemento | Estado |
|---|---|
| casos sintéticos | Seguros |
| sin RUT | ✅ |
| sin email | ✅ |
| sin teléfono | ✅ |
| sin nombres reales | ✅ |
| sin prompt completo | ✅ |
| sin output completo | ✅ |
| warnings seguros | ✅ |
| blockers seguros | ✅ |

## 13. Qué NO se implementó
- Cambios automáticos a la BD
- Actualización de los alias en producción
- Cron jobs reales
- Llamadas a IA real
- Integración en módulos productivos.

## 14. Tests creados
La suite cubre la validación de casos sintéticos, ejecución determinística del mock pipeline, cálculo de score y las recomendaciones mensuales, logrando >30 aserciones clave.

## 15. No integración con módulos productivos
El orquestador permanece abstraído y sin contacto con la lógica funcional actual del SaaS.

## 16. Riesgos pendientes
La precisión del *Teacher Acceptance Score* y *Safety Score* en la simulación dependará fuertemente de la calidad de los evaluadores reales (cuando se activen).

## 17. Próximo paso recomendado
18.22 — Provider Adapter Interface + Gemini adapter dry-run guard
