# PROFEA — Global QA A→K

## Resumen ejecutivo
- **Estado global:** Aprobado como release candidate interno.
- **Rama:** `main`
- **Commit inicial:** `736d21a feat: implement advanced institutional documents`
- **Fecha:** 2026-05-04
- **Veredicto:** ✅ Aprobado y listo para Fase L / Deploy.

## Estado por fase
| Fase | Módulo | Estado | Evidencia |
|------|--------|--------|-----------|
| A | Base, auth, RLS, planes, billing, guardrails | ✅ | Todas las tablas iniciales implementadas con RLS y Usage Engine integrado. |
| B | Evaluaciones + roster | ✅ | Flujo determinístico operativo. |
| C | Submissions + gradebook | ✅ | Flujo determinístico operativo. |
| D | Alert engine | ✅ | Motor de inferencia sin IA genera eventos sistemáticamente. |
| E | Pendientes / teacher tasks | ✅ | Flujo determinístico operativo. |
| F | Comunicaciones desde alertas/tareas | ✅ | Modal IA con límite. |
| G | Resumen semanal | ✅ | Card determinístico + IA narrativa opt-in. |
| H | Banco de preguntas + recursos | ✅ | Rutas, RLS, modales opt-in, sin cuellos de botella SSR. |
| I | Reforzamiento automático | ✅ | Sugerencias IA enriquecidas desde el banco de recursos. |
| J | Quality checker pedagógico | ✅ | Flujo desacoplado y seguro en componentes inline y form propio. |
| K | Documentos institucionales avanzados | ✅ | Total integración SSR, contexto enriquecido y modo público. |

## Rutas verificadas
| Ruta | Estado build | Estado runtime |
|------|--------------|----------------|
| `/` | OK | 307 (Redirect a `/app`) |
| `/app` | OK | 200 |
| `/app/banco-preguntas` | OK | 200 |
| `/app/recursos` | OK | 200 |
| `/app/reforzamiento` | OK | 200 |
| `/app/revision-pedagogica` | OK | 200 |
| `/app/documentos-institucionales` | OK | 200 |
| `/conoce-profea` | OK | 200 |

## Migraciones y RLS
| Migración | Tabla(s) | RLS | Estado |
|-----------|----------|-----|--------|
| `20260307000000...` a `20260501231000...` | Modulares genéricas (A-G) | Sí, `auth.uid() = user_id` | ✅ OK |
| `20260503000000_question_bank_resources.sql` | `question_bank_items`, `teaching_resources` | Sí, owner-only | ✅ OK |
| `20260504000000_reinforcement_suggestions.sql` | `reinforcement_suggestions` | Sí, owner-only | ✅ OK |
| `20260505000000_quality_checks.sql` | `quality_checks` | Sí, owner-only | ✅ OK |
| `20260506000000_institutional_documents.sql` | `institutional_documents` | Sí, owner-only | ✅ OK |

## Server actions
| Módulo | Auth guard | IA limit | usage event | Estado |
|--------|------------|----------|-------------|--------|
| Messages | Sí | Sí | `generate_message` | ✅ OK |
| Weekly Summary | Sí | Sí | `generate_weekly_summary` | ✅ OK |
| Question Bank | Sí | Sí | `generate_question_bank` | ✅ OK |
| Teaching Resource | Sí | Sí | `generate_teaching_resource` | ✅ OK |
| Reinforcement | Sí | Sí | `generate_reinforcement_suggestion` | ✅ OK |
| Quality Check | Sí | Sí | `run_quality_check` | ✅ OK |
| Inst. Documents | Sí | Sí | `generate_institutional_document` | ✅ OK |

## UI / AuthRequiredDialog
| Módulo | Sin sesión | Con sesión | Estado |
|--------|------------|------------|--------|
| Banco de preguntas | Vista Demo | CRUD activo | ✅ OK |
| Recursos educativos | Vista Demo | CRUD activo | ✅ OK |
| Reforzamiento | Vista Demo | Sugerencias IA y CRUD activo | ✅ OK |
| Quality Checker | Vista Demo | Ejecución de revisiones funcionales | ✅ OK |
| Documentos inst. | Vista Demo | Creación manual o con IA activos | ✅ OK |

*(Nota: La UI manual asume cumplimiento pleno según la inspección del código ya que `AuthRequiredDialog` y `isAuthError` interceptan todos los flujos de SSR)*

## IA y costos
| Acción | Evento usage | Bajo demanda | Estado |
|--------|--------------|--------------|--------|
| Generar recurso/banco | `generate_question_bank` / `generate_teaching_resource` | Sí, por modal docente | ✅ OK |
| Generar reforzamiento | `generate_reinforcement_suggestion` | Sí | ✅ OK |
| Revisar pedagogía | `run_quality_check` | Sí | ✅ OK |
| Generar doc. institucional | `generate_institutional_document` | Sí | ✅ OK |

## Seguridad
| Validación | Estado | Notas |
|------------|--------|-------|
| Exposición de API Keys al UI | ✅ Seguro | Verificado: `.env.local` excluido y no trackeado |
| Permisos Postgres | ✅ Seguro | RLS owner-only habilitado |
| Hardcoded Keys | ✅ Seguro | Ningún string expuesto en el repositorio. |

## Validaciones técnicas
| Comando | Resultado |
|---------|-----------|
| `npm run lint` | OK (Exit code 0) |
| `npm run build` | OK (Exit code 0) |
| `npm test` | OK (Exit code 0) |

## Pendientes antes de deploy
- Migraciones remotas por aplicar: PENDING
- Prueba UI final con usuario real: PENDING
- Variables Vercel/hosting: PENDING
- Revisión legal/privacidad: PENDING
- Backup Supabase previo a deploy: PENDING

## Veredicto final
A→K aprobado como release candidate interno. Siguiente: PROMPT 7 — migraciones remotas controladas + deploy checklist.
