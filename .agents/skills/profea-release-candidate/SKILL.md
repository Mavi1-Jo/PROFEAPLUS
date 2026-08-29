---
name: profea-release-candidate
description: Prepara COMPLETION-15/release candidate de Profe A+ con install limpio, replay de migraciones, staging/MP sandbox y working tree reproducible sin tocar Production.
---
# Release Candidate
- Decision Loop solo para reparaciones locales acotadas. Install/dependency/replay/staging/Preview/MP sandbox son macro, secuenciales y con aprobación explícita.
- Conteo de migraciones es dinámico; nunca hardcodear 38/39. Replay desde cero debe cubrir todas las migraciones actuales.
- Ejecutar types, lint, unit/integration/architecture, Playwright, build, secret+PII scans.
- Staging debe corresponder a los mismos bytes/candidato; QA visual y pagos sandbox.
- Documentación maestra reconciliada; working tree limpio y commit candidato solo con autorización específica.
- Production permanece untouched.
