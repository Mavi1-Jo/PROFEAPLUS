# PROMPT 18.17 — Tier Policy Engine free/paid/admin/institutional

## 1. Objetivo
Crear una capa pura y tipada (Tier Policy Engine) encargada de decidir si una operación IA específica está permitida o no, con base en la capa de usuario (`userTier`), los requerimientos operativos (`pipelineMode`, `modelAlias`, `sensitivityClass`), el costo estimado y otros límites configurados de tokens y pasos. Se busca aislar toda regla de negocio ligada a tiers en una sola pieza de código auditable y unitariamente testable.

## 2. Estado base
Anteriormente se definió el esqueleto del orquestador (18.15) y los registros de proveedores y modelos (18.16). No existía ninguna pieza central encargada de evaluar, antes de la ejecución, si el tier de usuario (por ejemplo, `free_trial`) tenía acceso a la característica requerida o si excedía los límites prudentes.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-orchestration/tier-policy.ts` | Definición central del motor de políticas con diccionarios de operaciones y funciones puras para validación de decisiones (evaluate, assert). |
| `src/lib/ai-orchestration/tier-policy.test.ts` | Batería extensiva de pruebas comprobando desde roles pagados denegados para gratuitos hasta excedentes de token de límites de capa. |
| `docs/PROMPT_18_17_TIER_POLICY_ENGINE_REPORT.md` | Reporte documentando este hito 18.17. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/lib/ai-orchestration/types.ts` | Adición de tipos `AiTierPolicyDecisionCode`, `AiTierLimits`, `AiTierOperationPolicy`, `AiTierPolicyRequest`, `AiTierPolicyDecision`. |
| `src/lib/ai-orchestration/index.ts` | Exportación pública del módulo `tier-policy.ts`. |
| `docs/CURRENT_PROJECT_STATUS.md` | Hito 18.17 añadido como éxito. |

## 5. Tiers soportados
| Tier | Propósito |
|---|---|
| free_trial | Usuarios sin suscripción de pago. Restricción absoluta a operaciones costosas o masivas. Límites bajos de input/output. |
| paid | Usuarios de pago individual. Acceso a modelos y operaciones estándar sin restricciones de AI Safety en documentos si la política lo permite. |
| admin | Administradores internos. Flexibilidad máxima, overrides y testing. |
| institutional | Establecimientos educacionales bajo suscripción. Comportamiento base similar a "paid" con límites holgados o customizables. |
| institutional_strict | Establecimientos educacionales con control hiper-seguro de PII y sensitivityClass limitados para todas las operaciones. |

## 6. Límites por tier
| Tier | Max input | Max output | Max cost | Max steps | Batch | Long docs | Premium finalizer |
|---|---:|---:|---:|---:|---|---|---|
| free_trial | 6,000 | 2,000 | 0.01 USD | 1 | false | false | false |
| paid | 128,000 | 8,192 | 0.20 USD | 3 | false | true | true |
| admin | 2,000,000 | 16,384 | 2.00 USD | 5 | true | true | true |
| institutional | 500,000 | 8,192 | 0.50 USD | 3 | true | true | true |
| institutional_strict| 250,000 | 8,192 | 0.30 USD | 3 | true | true | true |

## 7. Políticas por operación
| Operation key | Risk | Free trial | Paid | Admin | Institutional | Institutional strict |
|---|---|---|---|---|---|---|
| monthly_planning.analyze_document | medium | Sí | Sí | Sí | Sí | Sí |
| monthly_planning.generate_weeks | medium | Sí | Sí | Sí | Sí | Sí |
| monthly_planning.generate_materials | medium | NO | Sí | Sí | Sí | Sí |
| monthly_planning.adjust_material | low | Sí | Sí | Sí | Sí | Sí |
| reports.generate | high | NO | Sí | Sí | Sí | Sí |
| messages.generate | high | Sí | Sí | Sí | Sí | Sí |
| weekly_summary.generate | medium | Sí | Sí | Sí | Sí | Sí |
| reinforcement.generate | medium | Sí | Sí | Sí | Sí | Sí |
| test_prep.suggest_blueprint | medium | Sí | Sí | Sí | Sí | Sí |
| test_prep.generate_document | high | NO | Sí | Sí | Sí | Sí |
| test_prep.adjust_document | medium | NO | Sí | Sí | Sí | Sí |
| test_prep.regenerate_section | medium | NO | Sí | Sí | Sí | Sí |
| test_prep.rebuild_answers | medium | NO | Sí | Sí | Sí | Sí |
| institutional_documents.generate | high | NO | NO* | Sí | NO* | NO* |
| evaluations.generate | critical | NO | NO* | Sí | NO* | NO* |
| evaluations.analyze_results | critical | NO | NO* | Sí | NO* | NO* |

\* *Ver sección 8 para detalle del bloqueo temporal por AI Safety pendiente.*

## 8. Operaciones bloqueadas por AI Safety pendiente
| Operation key | Tier afectado | Motivo |
|---|---|---|
| institutional_documents.generate | free_trial, paid, institutional, institutional_strict | AI Safety no completado en 18.x. |
| evaluations.generate | free_trial, paid, institutional, institutional_strict | AI Safety no completado en 18.x. |
| evaluations.analyze_results | free_trial, paid, institutional, institutional_strict | AI Safety no completado en 18.x. |

## 9. Validaciones anti-configuración
| Validación | Estado |
|---|---|
| todas las operation keys tienen política | Validado OK |
| no hay políticas duplicadas | Validado OK |
| enabledForTiers no vacío | Validado OK |
| allowedPipelineModes no vacío | Validado OK |
| allowedModelAliases no vacío | Validado OK |
| allowedSensitivityClasses no vacío | Validado OK |
| limitsByTier completo para tiers habilitados | Validado OK |
| requiresHumanReview siempre true | Validado OK |
| requiresAiSafety siempre true | Validado OK |
| operaciones pendientes AI Safety bloqueadas para usuarios normales | Validado OK |
| sin process.env | Validado OK |
| sin imports SDK IA | Validado OK |
| sin llamadas reales a modelos | Validado OK |

## 10. No integración confirmada
| Área | Estado |
|---|---|
| Planificación mensual | No modificada |
| Mensajes | No modificada |
| Reportes | No modificada |
| Reforzamiento | No modificada |
| Weekly Summary | No modificada |
| Documentos institucionales | No modificada |
| Evaluaciones | No modificada |
| provider-gateway | No modificado |
| LangChain | No reemplazado |
| Billing/Checkout | No modificado |
| Admin UI | No modificada |

## 11. Validaciones
| Comando | Resultado |
|---|---|
| operation-contract.test.ts | Aprobado ✅ |
| model-registry.test.ts | Aprobado ✅ |
| tier-policy.test.ts | Aprobado ✅ |
| student-alias.test.ts | Aprobado ✅ |
| ai-safe-payload.test.ts | Aprobado ✅ |
| data-safety-check.test.ts | Aprobado ✅ |
| message-safe-context.test.ts | Aprobado ✅ |
| report-safe-context.test.ts | Aprobado ✅ |
| weekly-summary-safe-context.test.ts | Aprobado ✅ |
| monthly-planning-safe-context.test.ts | Aprobado ✅ |
| npm run lint | 0 errores (warnings de rules `any`/`no-unused-vars` ignorados) |
| npx tsc --noEmit | Aprobado ✅ |
| npm run build | Aprobado ✅ |

## 12. Seguridad
- .env.local leído: NO
- .env leído: NO
- Secrets impresos: NO
- Supabase remoto tocado: NO
- Migraciones ejecutadas: NO
- MercadoPago tocado: NO
- Production tocada: NO
- Push realizado: NO

## 13. Deploy Preview
- URL: `https://profeaplus-a5rcx7e4t-mavi-innovaitions-projects.vercel.app` (misma Preview generada sin cambios de hash que la alteren)
- Target: null
- Production tocada: NO

## 14. Commit
- Hash: _pendiente tras generación de este documento_
- Mensaje: `feat: add AI tier policy engine`
- Push: NO

## 15. Resultado
PROMPT 18.17 aprobado: **SÍ**

## 16. Observaciones
- Riesgos: La carga cognitiva de mantener sincronizadas en este Engine las `AiOperationKey` (agregadas cuando se implementa un módulo nuevo) es vital. Si se crea una Action de IA sin registrar su policy y operation key, el evaluador arrojará un error estricto deteniendo toda ejecución.
- Limitaciones: No consulta bases de datos ni servicios de facturación externos (stripe/mercadopago). Asume que el caller proveyó el objeto `request.userTier` adecuadamente validado mediante una capa autenticadora superior (a implementar).
- Próximo paso recomendado: `18.18 — Quality Measurement Engine + rúbricas por operación`
