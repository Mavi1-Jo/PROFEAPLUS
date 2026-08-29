---
name: profea-final-audit
description: Ejecuta Stage 12 de Profe A+ como auditoría read-only 105/105 y detecta regresiones sin crear Stage 13.
---
# Final Audit
- Read-only: no arreglar producto dentro de Stage 12.
- Releer 105 requisitos contra bytes, pruebas y evidencia del release candidate.
- Exigir 105 FULFILLED, 0 partial/failed/unverified/open, clean tree y Production untouched.
- Si aparece defecto: identificar requisito y Stage existente responsable; volver allí por ruta macro. Nunca Stage/Prompt 13.
