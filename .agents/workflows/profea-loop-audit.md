# /profea-loop-audit — auditoría read-only de la configuración del loop

No modifiques producto.
1. `node .agents/scripts/profea-decision-governor.mjs selftest`
2. `node .agents/scripts/profea-loop-controller.mjs selftest`
3. Valida `docs/agent-loops/CURRENT_LOOP_TEMPLATE.json`.
4. Comprueba que Planner/Executor/Evaluator tienen herramientas y modelos separados.
5. Comprueba que Stop Hook queda inerte sin loop activo.
6. Comprueba guard: Git destructivo/env denegados; git status permitido.
Termina `PROFEA_LOOP_AUDIT_PASS` solo si todo está PASS.
