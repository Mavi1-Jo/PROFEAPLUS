# Profe A+ — playbook de las 12 Stages

La Stage viva siempre se lee de `.profea-closure/CURRENT_STAGE.json`. Este documento describe intención estable.

1. Closure Engine Bootstrap — Control Plane; Decision Loop de producto prohibido.
2. C06-R3 — EPHEMERAL + PII/OCR fail-closed + owner context + provider boundary.
3. C06-R4 — teacher edit/approval + atomic persistence/reload; no nota definitiva previa.
4. Truthful UX — marca/modos/copy, navegación mobile=desktop, dashboard real, errores seguros.
5. Monthly Planning — transacción, rollback, idempotencia, concurrencia, state machine y E2E.
6. Test Prep — fuentes faltantes, banco, versiones, DOCX/PDF, share/ownership y E2E.
7. Commercial + Usage — legacy credits no reactivable, Usage fail-closed, límites Free, precio/MP staging y claims reales.
8. Exports — report + auth/ownership/cross-tenant + signed/share hardening + PDF real.
9. COMPLETION-13 — env contract, orchestrator, telemetry persistida/PII-safe.
10. COMPLETION-14 — suite transversal Integration/Playwright de negocio.
11. COMPLETION-15 — release candidate: local repairs pueden usar loop; install/replay/staging/MP sandbox son macro y con aprobación humana.
12. Final Audit — read-only 105/105; si hay defecto, volver a una Stage existente, nunca crear 13.
