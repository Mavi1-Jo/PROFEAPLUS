---
name: profea-regression-guard
description: Protege funcionalidades/requisitos ya certificados de Profe A+ mientras se completa otro módulo. Usar en toda Stage o cambio que toque archivos compartidos.
---
# Regression Guard
- Trata `FULFILLED + regression_invariant=true` como contrato protegido.
- Identifica invariantes afectados por los archivos permitidos y ejecuta primero sus tests existentes; no los reescribas para adaptarlos al cambio.
- Para archivos compartidos (gateway, usage, auth, repositories, layout) exige regresión de consumidores vecinos.
- Si resolver el target exige romper un requisito cumplido: STOP/HUMAN; no intercambiar un PASS por otro.
- En Stages 10–11 revisar todos los FULFILLED.
