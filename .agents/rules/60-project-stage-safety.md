# Stage-aware safety — Profe A+ Control Plane V7.0.0

- Antes de planificar cierre, lee Stage viva y `profea-stage-policy.json`; no uses una Stage del prompt si contradice el filesystem.
- Cada Goal Contract schema 4 declara `stageContract.stageId` y `targetRequirementIds`; solo pueden ser requisitos abiertos asignados a la Stage actual.
- Requisitos `FULFILLED/regression_invariant=true` son protegidos. El packet de review incluye los invariantes relevantes; no sacrifiques un cierre previo para resolver otro.
- Riesgo mínimo es el máximo entre riesgo por archivo y riesgo por Stage. Server Actions/API/Supabase/IA/Usage/Payments son HIGH como mínimo.
- Tests existentes son oráculo: por defecto no editables. Si una modificación legítima es imprescindible debe enumerarse en `testMutationPolicy.editableExistingTests` antes de aprobación humana.
- Stage 11: remotos/release macro fuera del Decision Loop. Stage 12: read-only, sin escritura de producto.
- Usa Skills específicos por módulo; no cargues documentación masiva innecesaria.
