---
name: profea-stage-contract
description: Vincula un Goal Contract a la Stage viva y a requisitos 105/105 de Profe A+. Usar siempre al planificar o reanudar una Stage de cierre.
---
# Stage Contract
1. Lee `.profea-closure/CURRENT_STAGE.json`, `MASTER_REQUIREMENTS.json`, `MASTER_DECISIONS.json` y `.agents/config/profea-stage-policy.json`.
2. No confíes en el número de Stage escrito en un prompt si el filesystem difiere; ante inconsistencia, HUMAN/repair macro.
3. Target IDs: solo requisitos OPEN con `primary_closure_stage` igual a la Stage viva.
4. Protege requisitos FULFILLED; usa regresiones de la policy.
5. Decision Loop prohibido en Stage 1 y 12; Stage 11 solo local repairs.
6. No avances Stage desde el loop.
