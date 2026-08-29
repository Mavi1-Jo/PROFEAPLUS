---
name: profea-test-prep
description: Completa Preparación de pruebas Profe A+: fuentes, banco, versiones, DOCX/PDF, share, ownership y E2E.
---
# Test Prep
- Preserva T01-T04/T13: biblioteca, wizard, blueprint y preguntas editables.
- Implementa fuentes reinforcement y evaluation sin duplicar lógica; valida owner/contexto.
- Integra Banco de preguntas para guardar/reutilizar con ownership.
- Define outputs estudiante/docente; respuestas/pauta solo en versión docente.
- DOCX y PDF deben ser archivos reales si se ofrecen. `window.print()` no cuenta como export PDF.
- Share/export: auth/owner, token hash, expiración, revocación, MIME/filename seguro.
- Si PDF necesita dependencia nueva, sal del loop y usa workflow de dependency maintenance; no alteres package/oracle dentro del loop.
