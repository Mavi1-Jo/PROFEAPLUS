# COMPLETION STATUS MATRIX

| ID | Dominio | Descripción | Severidad | Archivo(s) | Evidencia | Estado inicial | Completion responsable | Dependencias | Criterio de cierre | Estado final | Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|
| C-001 | Evaluaciones | Rúbricas con persistencia simulada | Alta | `src/app/actions/rubrics.ts` | Error devuelto | NO CONFIRMADO | C-00 | | Fallar explícito o persistir | COMPLETADO | |
| C-002 | Evaluaciones | Historial legacy de grading con persistencia simulada | Alta | `src/app/actions/assessments.ts` | Error devuelto | NO CONFIRMADO | C-00 | | Fallar explícito o persistir | COMPLETADO | |
| C-003 | Reportes | Informes legacy con persistencia simulada | Alta | `src/app/actions/documents.ts` | Error devuelto | NO CONFIRMADO | C-00 | | Fallar explícito o persistir | COMPLETADO | |
| C-004 | Memoria | Memoria pedagógica incompleta | Media | `src/app/actions/memory.ts` | Por confirmar | NO CONFIRMADO | C-00 | | Fallar explícito o persistir | COMPLETADO | |
| C-005 | Memoria | Memoria guardada sin aprobación docente | Media | `src/app/actions/memory.ts` | Por confirmar | NO CONFIRMADO | C-00 | | Guardar con aprobación | COMPLETADO | |
| C-006 | Seguridad | Adjuntos visuales sin saneamiento integral | Alta | `src/app/actions/grading.ts` | Bloqueado en input | NO CONFIRMADO | C-00 | | Bloqueo server-side | COMPLETADO | |
| C-007 | Evaluaciones | Grading fuera del gateway | Media | `src/app/actions/quality-checks.ts` | grading routes all four AI nodes through runAiGateway<br>direct provider SDK/API-key bypass removed<br>multimodal attachments preserved<br>structured output converted through gateway<br>runtime responses validated with Zod<br>focused tests, TypeScript, lint and build passed | NO CONFIRMADO | C-01 | | Gateway integrado | COMPLETADO | 8f0a2eacb62455c888e595717a6e438322a44df1 |
| C-008 | Reportes | Informes fuera del gateway | Media | `src/app/actions/report.ts` | four report AI nodes routed through runAiGateway<br>operation report_generate used by all four nodes<br>direct provider SDK/API-key bypass removed<br>authenticated userId and verified safety metadata transported through RunnableConfig<br>human feedback sanitized before resume<br>structured output validated with JSON.parse and Zod<br>gateway fallback preserved without resume or double-metrics risk<br>focused tests, TypeScript, targeted ESLint, global lint and build passed | NO CONFIRMADO | C-01 | | Gateway integrado | COMPLETADO | 5684fd938199663662cc759c7a03878808685d93 |
| C-009 | Seguridad | Legal guard ausente en grading | Alta | `src/app/actions/grading.ts` | Agregado requireCurrentLegalAcceptance | NO CONFIRMADO | C-00 | | requireCurrentLegalAcceptance() | COMPLETADO | |
| C-010 | Seguridad | Legal guard ausente en memoria | Alta | `src/app/actions/memory.ts` | Agregado requireCurrentLegalAcceptance | NO CONFIRMADO | C-00 | | requireCurrentLegalAcceptance() | COMPLETADO | |
| C-011 | Seguridad | Legal guard ausente en estilo | Alta | `src/app/actions/style.ts` | Agregado requireCurrentLegalAcceptance | NO CONFIRMADO | C-00 | | requireCurrentLegalAcceptance() | COMPLETADO | |
| C-012 | Pagos | Checkout legacy activo | Crítica | `src/app/api/payments/checkout/` | Devuelve 410 Gone | NO CONFIRMADO | C-00 | | 410 Gone / Fallo cerrado | COMPLETADO | |
| C-013 | Pagos | Recargas legacy ejecutables | Crítica | `src/app/actions/ai-credit-recharges.ts` | Throw error en create | NO CONFIRMADO | C-00 | | Bloqueadas | COMPLETADO | |
| C-014 | Pagos | Pago no sincronizado con user_entitlements | Alta | Webhooks / Checkout | Por confirmar | NO CONFIRMADO | C-01 | | Sincronización real | PENDIENTE | |
| C-015 | Arquitectura | Sistema de límites fragmentado | Media | TBD | Por confirmar | NO CONFIRMADO | C-01 | | Unificación | PENDIENTE | |
| C-016 | Negocio | Límites comerciales incompletos | Media | TBD | Por confirmar | NO CONFIRMADO | C-01 | | Límites Free/Profe A+ exactos | PENDIENTE | |
| C-017 | Admin | Paneles admin en preparación | Baja | `src/app/admin/` | No existen | NO CONFIRMADO | C-01 | | Eliminados o funcionales | CANCELADO | |
| C-018 | UI | Copy visible obsoleto o técnico | Baja | UI components | Por confirmar | NO CONFIRMADO | C-00 | | Eliminado (Ej: PROMPT 15.5) | PENDIENTE | |
| C-019 | UI | Marketing superior a funcionalidad real | Baja | Landing/Pricing | Por confirmar | NO CONFIRMADO | C-01 | | Sincronizado con realidad | PENDIENTE | |
| C-020 | Seguridad | Exportaciones no auditadas | Media | Funciones export | Por confirmar | NO CONFIRMADO | C-01 | | Auditadas y sanitizadas | PENDIENTE | |
| C-021 | Seguridad | HTML de impresión de informes no escapado | Alta | `src/components/reports/report-wizard.tsx` | Usa textContent | NO CONFIRMADO | C-00 | | HTML sanitizado (no ejecutable) | COMPLETADO | |
| C-022 | Arquitectura | Orchestrator runtime incompleto | Media | `src/lib/ai-orchestration/` | Por confirmar | NO CONFIRMADO | C-01 | | Completado | PENDIENTE | |
| C-023 | Docs | Variables de entorno sin documentar | Baja | `.env.example` | Por confirmar | NO CONFIRMADO | C-00 | | Actualizado .env.example | PENDIENTE | |
| C-024 | QA | Tests de negocio insuficientes | Media | `tests/` | Por confirmar | NO CONFIRMADO | C-01 | | Tests añadidos | PENDIENTE | |
| C-025 | Seguridad | RLS multi-tenant sin E2E completo | Media | Migraciones | Por confirmar | NO CONFIRMADO | C-01 | | Tests E2E RLS | PENDIENTE | |
| C-026 | Arquitectura | Planificación semanal ambigua | Media | `src/app/actions/monthly-planning.ts` | Por confirmar | NO CONFIRMADO | C-01 | | Unificada | PENDIENTE | |
| C-027 | Arquitectura | Código legacy y archivos sin valor no clasificados | Baja | Repositorio | Realizado análisis inicial | NO CONFIRMADO | C-00 | | Evaluados y eliminados | COMPLETADO | |

> **R6 (2026-07-19):** Se retiraron los dos `eslint-disable` de archivo introducidos en R5 de `memory-behavioral.test.ts` y `style-behavioral.test.ts`. Behavioral tests tipados sin bypasses usando `AiGatewayResponse`, `DataSafetyCheckResult`, `ReturnType<>` y `satisfies`.
