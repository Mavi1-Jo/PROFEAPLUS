# Profe A+ — mapa funcional y rutas pavimentadas (v5.1.2)

Este mapa es de navegación, no un snapshot de estado. El código/Closure Engine vigente prevalece.

## Núcleo docente
- Cursos/estudiantes: `src/app/actions/courses.ts`, `students.ts`, páginas `app/cursos/**`, `app/estudiantes`. Preservar owner-only/RLS, eliminación segura y aislamiento cross-tenant.
- Evaluaciones/rúbricas/grading/gradebook: `evaluations.ts`, `rubrics*.ts`, `grading*.ts`, `gradebook.ts`, `src/lib/ai/graph/grading/**`. IA genera borrador; aprobación docente antes de nota/persistencia definitiva.
- Informes/memoria/historial: `report.ts`, `reports-persistence.ts`, `memory*.ts`, historial estudiante. Preservar aprobación/versionado/proveniencia.

## Productividad docente
- Alertas/tareas/reforzamiento/resumen/recursos/banco: `alerts.ts`, `tasks.ts`, `reinforcement*.ts`, `weekly-summary.ts`, `resources.ts`, `question-bank.ts`.
- Documentos/comunicaciones/quality/style: `institutional-documents.ts`, `messages.ts`, `quality-checks.ts`, `style.ts`. Toda comunicación sensible sigue bajo revisión docente.

## Planificación mensual
- Acción principal: `src/app/actions/monthly-planning.ts`; UI `src/app/app/planificacion-mensual/**`; safe context `src/lib/ai-safety/monthly-planning-safe-context.ts`.
- Conservar M01–M05; cierre pendiente se centra en transacción/rollback/idempotencia/concurrencia, E2E de estados y copy vigente.

## Preparación de pruebas
- Acción principal: `src/app/actions/test-prep.ts`; DOCX `src/lib/test-prep-docx.ts`; UI `src/app/app/preparacion-pruebas/**`; API share/export `src/app/api/public/test-prep/**`, `src/app/api/exports/test-prep/**`.
- Integraciones esperadas: planificación mensual, reforzamiento, evaluación existente y banco de preguntas. Export/Share debe mantener ownership, expiración y versiones docente/estudiante.

## Comercial y Usage
- Contrato visible: Gratis + Profe A+ USD 22/mes; sin créditos/recargas/costo por operación visibles.
- Rutas: `src/lib/profea-usage.ts`, `plans.ts`, MercadoPago, billing y APIs payment. Legacy credits es compatibilidad no visible/no reactivable. Production bloqueada.

## Exportaciones
- APIs: `api/exports/report`, `institutional-document`, `test-prep`; public share de Test Prep. Auth/owner/cross-tenant, filename/MIME seguro, expiración/revocación. Si UI promete PDF, debe existir archivo PDF real o retirarse la promesa.

## IA / privacidad / observabilidad
- Gateway canónico `src/lib/ai/provider-gateway.ts`; safety `src/lib/ai-safety/**`; multimodal `src/lib/multimodal/**`; orchestration `src/lib/ai-orchestration/**`.
- C06: adjuntos EPHEMERAL, extracción/OCR local, PII y confidence fail-closed antes de Usage/Provider. AulaGuard permanece observe_only/shadow/simulate.
- Observabilidad: telemetría persistida debe ser PII-safe; no exponer provider/infrastructure al docente.

## UX
- Sidebar/layout y navegación móvil deben ser equivalentes; dashboard usa datos reales; errores públicos son provider/infra-neutral. Marca oficial siempre `Profe A+`, modos `Rápido / Recomendado / Avanzado`.

## Release
- Stages 11–12 son de release/auditoría. Conteo de migraciones siempre dinámico. Ningún Decision Loop usa Production, Vercel remoto, Supabase remoto o MercadoPago real.
