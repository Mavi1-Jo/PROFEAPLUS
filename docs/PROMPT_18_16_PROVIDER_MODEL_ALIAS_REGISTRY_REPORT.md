# PROMPT 18.16 — Provider Registry + Model Registry + Alias Resolver

## 1. Objetivo
Definir y establecer la arquitectura tipada de catálogos para Proveedores, Modelos y sus respectivos Aliases (Provider Registry, Model Registry, Alias Resolver), estableciendo la separación entre la clave conceptual requerida por un Server Action (ej. `budget_text_current`) y el modelo físico real que procesa la petición (ej. `gemini-1.5-flash-8b` o `deepseek-chat`). Todo esto configurado para no efectuar llamadas reales y proveer un entorno seguro de configuración (mocked/dry-run).

## 2. Estado base
El Orchestrator implementado en 18.15 poseía la capa externa de contratos (`runAiOperation`, `AiOperationRequest`, `AiSafeContextContract`), pero carecía de la capacidad interna para discriminar, ponderar o enrutar hacia modelos y proveedores concretos. No había tipos ni catálogos.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-orchestration/provider-registry.ts` | Listado central y validable de Proveedores IA, sus puntajes y env keys. |
| `src/lib/ai-orchestration/model-registry.ts` | Listado estricto de todos los modelos soportados, costos (placeholder/manuales) y roles. |
| `src/lib/ai-orchestration/model-alias-resolver.ts` | Componente central para la resolución abstracta de aliases con fallback dinámico condicionado. |
| `src/lib/ai-orchestration/model-registry.test.ts` | Batería de 25 pruebas unitarias asegurando el funcionamiento y la seguridad. |
| `docs/PROMPT_18_16_PROVIDER_MODEL_ALIAS_REGISTRY_REPORT.md` | Este reporte documentando el hito 18.16. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/lib/ai-orchestration/types.ts` | Se extendieron y refinaron los tipos requeridos para `AiModelCapability`, `AiModelStability`, `AiDataSensitivityClass` y las definiciones de los registries. |
| `src/lib/ai-orchestration/index.ts` | Exporta los tres nuevos archivos para que puedan ser usados sin importar las rutas profundas. |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado con el hito 18.16 completado. |

## 5. Provider Registry
| Provider | Enabled | Env key name | Lee env real | Llama API |
|---|---|---|---|---|
| google_gemini | SÍ | GOOGLE_GENERATIVE_AI_API_KEY | NO | NO |
| openai | NO | OPENAI_API_KEY | NO | NO |
| deepseek | NO | DEEPSEEK_API_KEY | NO | NO |
| anthropic | NO | ANTHROPIC_API_KEY | NO | NO |
| custom_openai_compatible | NO | CUSTOM_LLM_API_KEY | NO | NO |
| mock_provider | SÍ | __MOCK_PROVIDER_NO_ENV__ | NO | NO |

## 6. Model Registry
| Model key | Provider | Enabled | Stability | Roles | Tiers |
|---|---|---|---|---|---|
| mock.budget_text | mock_provider | SÍ | stable | generator, formatter... | free_trial, paid... |
| mock.balanced_text | mock_provider | SÍ | stable | reviewer, safety... | free_trial, paid... |
| mock.premium_text | mock_provider | SÍ | stable | critic, finalizer... | paid, admin... |
| google_gemini.budget_text | google_gemini | NO | stable | generator, formatter... | free_trial, paid... |
| google_gemini.balanced_text | google_gemini | NO | stable | reviewer, safety... | free_trial, paid... |
| google_gemini.premium_text | google_gemini | NO | stable | critic, finalizer... | paid, admin... |
| deepseek.budget_text | deepseek | NO | experimental | generator, json... | admin |
| deepseek.balanced_text | deepseek | NO | experimental | critic, validator... | admin |
| openai.premium_text | openai | NO | stable | generator, critic... | admin |
| anthropic.long_context | anthropic | NO | stable | generator, distiller... | admin |
| custom_openai_compatible.generic_text | custom... | NO | experimental | generator | admin |

## 7. Alias Resolver
| Alias | Default model | Fallbacks | Roles |
|---|---|---|---|
| budget_text_current | mock.budget_text | google_gemini.budget_text, deepseek.budget_text | generator, formatter... |
| balanced_text_current | mock.balanced_text | google_gemini.balanced_text | generator, reviewer... |
| premium_text_current | mock.premium_text | google_gemini.premium_text, openai.premium_text | generator, critic... |
| json_repair_current | mock.budget_text | google_gemini.budget_text, deepseek.budget_text | json_repair |
| long_context_current | mock.premium_text | google_gemini.premium_text, anthropic.long_context | generator, distiller |
| safety_review_current | mock.balanced_text | google_gemini.balanced_text, openai.premium_text | safety_reviewer |
| context_distiller_current | mock.budget_text | google_gemini.budget_text, anthropic.long_context | context_distiller |

## 8. Tiers soportados
- `free_trial`
- `paid`
- `admin`
- `institutional`
- `institutional_strict`

## 9. Sensitivity classes soportadas
- `public_curricular`
- `educational_context`
- `student_safe_alias`
- `institutional_document`
- `sensitive_student_data`
- `blocked_sensitive_data`

## 10. Validaciones anti-configuración peligrosa
| Validación | Estado |
|---|---|
| providers sin duplicados | Creado y validado |
| models sin duplicados | Creado y validado |
| aliases sin duplicados | Creado y validado |
| modelos apuntan a providers existentes | Creado y validado |
| aliases apuntan a modelos existentes | Creado y validado |
| fallbacks apuntan a modelos existentes | Creado y validado |
| costos no negativos | Creado y validado |
| scores 0..10 | Creado y validado |
| envKeyName no contiene secreto real | Creado y validado |
| sin process.env | Verificado |
| sin imports SDK IA | Verificado |
| sin llamadas reales a modelos | Verificado |

## 11. Qué NO se implementó
- Runtime que lea las API keys desde `process.env`.
- Conectores SDK (Provider Adapters).
- Pipeline runner para ejecutar la operación real.
- Sustitución de dependencias en las funciones de LangChain.

## 12. Tests creados
Batería unitaria que prueba exhaustivamente validaciones estructurales de los registros y flujos del resolvedor bajo distintos `tiers`, validando de igual manera la exclusión y aceptación ante fallbacks. Todos aprobaron exitosamente.

## 13. No integración con módulos productivos
Verificado en 100%. No se ha insertado esta lógica en el pipeline existente y ningún componente llama a las herramientas de validación de este orquestador todavía. Se mantienen los conectores legacy (`provider-gateway.ts` y LangChain).

## 14. Riesgos pendientes
- Riesgo moderado en la desactualización futura de los datos sobre costos manuales, lo que requiere un mantenimiento regular.
- El tier default de los modelos comerciales Mock está actualmente habilitado (enabled: true), lo que permite pasar pruebas unitarias pero requerirá apagado condicionado para pruebas E2E contra LLMs reales.

## 15. Próximo paso recomendado
Avanzar a **18.17 — Tier Policy Engine free/paid/admin/institutional** para interconectar estas reglas de base con la validación profunda del usuario actuante.
