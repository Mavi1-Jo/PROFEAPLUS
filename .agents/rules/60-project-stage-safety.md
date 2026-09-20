# Stage-aware safety — Profe A+ Control Plane V7.0.0

- Antes de planificar cierre, lee Stage viva y `profea-stage-policy.json`; no uses una Stage del prompt si contradice el filesystem.
- Cada Goal Contract schema 4 declara `stageContract.stageId` y `targetRequirementIds`; solo pueden ser requisitos abiertos asignados a la Stage actual.
- Requisitos `FULFILLED/regression_invariant=true` son protegidos. El packet de review incluye los invariantes relevantes; no sacrifiques un cierre previo para resolver otro.
- Riesgo mínimo es el máximo entre riesgo por archivo y riesgo por Stage. Server Actions/API/Supabase/IA/Usage/Payments son HIGH como mínimo.
- Tests existentes son oráculo: por defecto no editables. Si una modificación legítima es imprescindible debe enumerarse en `testMutationPolicy.editableExistingTests` antes de aprobación humana.
- Stage 11: remotos/release macro fuera del Decision Loop. Stage 12: read-only, sin escritura de producto.
- **Separación CERTIFICATION_STAGE vs MASTER_PHASE**: `CERTIFICATION_STAGE=12, STATUS=PASSED` es la evidencia histórica inmutable. Los cursos de trabajo operativo del Prompt Maestro (`MASTER_PHASE=0, 1, 2...`) no crean Stage 13 ni reinician Stage 12; operan sobre su propio cursor de Master Run.
- Usa Skills específicos por módulo; no cargues documentación masiva innecesaria.
