# /profea-handoff — checkpoint seguro antes de cambiar de cuenta

1. Si `.profea-loop/state.json` está activo, ejecuta `/profea-loop-pause`.
2. Espera a que no queden subagentes ni comandos activos.
3. Ejecuta `node .agents/scripts/profea-handoff-state.mjs capture`.
4. Actualiza `docs/agent-handoffs/CURRENT_TASK.md` solo con estado factual, pendientes, decisiones, loopId/nextAction si existe y riesgos.
5. No incluyas secretos.
6. Termina `SAFE_TO_SWITCH_ACCOUNT` solo cuando el checkpoint esté consistente.
El cambio de cuenta es manual; nunca Auto Rotate/Auto Switch.
