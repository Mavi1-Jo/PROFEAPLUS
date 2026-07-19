# COMPLETION STATUS MATRIX

| ID | Dominio | Descripción | Severidad | Archivo(s) | Evidencia | Estado inicial | Completion responsable | Dependencias | Criterio de cierre | Estado final | Commit |
|---|---|---|---|---|---|---|---|---|---|---|---|
| C-001 | Evaluaciones | Rúbricas con persistencia simulada | Alta | `src/app/actions/rubrics.ts` | Error devuelto | NO CONFIRMADO | C-00 | | Fallar explícito o persistir | COMPLETADO | |
| C-002 | Evaluaciones | Rúbricas (Rubrics) | Alta | `teacher_rubrics` | Implementado | NO CONFIRMADO | C-01 | | `teacher_rubrics` implementado y actions migradas | COMPLETADO | |
| C-003 | Evaluaciones | Historial de Correcciones (Assessments) | Alta | `gradebook_entries` | Implementado | NO CONFIRMADO | C-01 | | `gradebook_entries` y `assessment_submissions` implementados | COMPLETADO | |
| C-004 | Memoria | Memoria pedagógica incompleta | Media | `src/app/actions/memory.ts` | Por confirmar | NO CONFIRMADO | C-00 | | Fallar explícito o persistir | COMPLETADO | |
| C-005 | Memoria | Informes Pedagógicos (Documents) | Media | `pedagogical_reports` | Implementado | NO CONFIRMADO | C-01 | | `pedagogical_reports` implementado y actions migradas | COMPLETADO | |
| C-006 | Seguridad | Adjuntos visuales sin saneamiento integral | Alta | `src/app/actions/grading.ts` | Bloqueado en input | NO CONFIRMADO | C-00 | | Bloqueo server-side | COMPLETADO | |
| C-007 | Evaluaciones | Grading fuera del gateway | Media | `src/app/actions/quality-checks.ts` | Por confirmar | NO CONFIRMADO | C-01 | | Gateway integrado | PENDIENTE | |
| C-008 | Reportes | Memoria Pedagógica e Historial | Media | `student_memories` | Implementado | NO CONFIRMADO | C-01 | | `student_memories` alterado para ciclo de vida y unificación | COMPLETADO | |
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
