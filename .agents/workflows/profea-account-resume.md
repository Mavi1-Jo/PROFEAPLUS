# /profea-account-resume — reanudar después de cambio manual de cuenta

1. Lee `docs/agent-handoffs/CURRENT_TASK.md`.
2. Ejecuta `node .agents/scripts/profea-handoff-state.mjs verify`.
3. Si el checkpoint no coincide con Git/HEAD/working tree esperado, detente; no descartes diferencias ni repitas evidencia ya probada.
4. Resume el contexto de cuenta en máximo 10 líneas y determina el controlador activo:
   - Decision Loop pausado → usa `/profea-loop-resume`.
   - Closure Engine interrumpido → usa `/profea-resume`.
   - Ninguno → continúa desde `CURRENT_TASK.md`.
5. Nunca ejecutes simultáneamente `/profea-loop-run` y `/profea-stage` sobre el mismo working tree.
6. Si el estado es ambiguo, termina `HUMAN_DECISION_REQUIRED`; no adivines.
