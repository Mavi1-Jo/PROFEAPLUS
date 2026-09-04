# /profea-loop-run — ejecutar Decision Loop Control Plane V7.0.0
1. `controller status`; obedece solo `nextAction`.
2. `OWNER_APPROVAL_REQUIRED`: no avances; usa `/profea-loop-plan`/approve-plan con owner.
3. `BEGIN_TASK`: controller begin.
4. `RUN_PLANNER`: planner-packet → Planner → controller plan-task/replan.
5. `RUN_EXECUTOR`: executor-packet → Executor → executor-done.
6. `VERIFY_TASK`: controller verify. No ejecutar tests npm/npx directos.
7. `RECORD_ROOT_CAUSE`: Planner analiza fallo idéntico y registra controller root-cause; luego repair.
8. `RUN_EVALUATOR`: `evaluator-packet --reviewer standard`; invoca Evaluator fresco; registra verdict con packetId+packetSha256.
9. `RUN_SECURITY_REVIEW`: solo tras standard PASS; packet security → Security Reviewer fresco.
10. COMPLETE_TASK solo con verify + reviews frescos mismo hash.
11. FINAL_VERIFY → FINAL_EVALUATOR standard → security si high/critical → LOOP_COMPLETE.
12. Nunca avances la Stage macro; Closure Engine lo hace aparte.

Antes de cada RUN confirma que stageContract sigue coincidiendo con Stage física y policy.
