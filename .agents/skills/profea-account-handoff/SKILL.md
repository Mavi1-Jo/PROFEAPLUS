---
name: profea-account-handoff
description: Crea o consume un checkpoint verificable al cambiar entre cuentas de Antigravity, evitando pérdida de contexto y trabajo. Usar antes y después de cualquier cambio manual de cuenta.
---
# Account Handoff
Antes de cambiar:
1. Detén subagentes y comandos activos.
2. Guarda archivos.
3. Ejecuta `node .agents/scripts/profea-handoff-state.mjs capture`.
4. Actualiza `docs/agent-handoffs/CURRENT_TASK.md` sin secretos ni PII.
5. Cambia de cuenta solo cuando el agente indique SAFE_TO_SWITCH.
Después de cambiar:
1. Confirma visualmente alias activo.
2. Abre conversación nueva.
3. Ejecuta `node .agents/scripts/profea-handoff-state.mjs verify`.
4. Continúa solo si branch, HEAD y hashes coinciden; si no, detente.

## Integración con Closure Engine
`/profea-resume` está reservado a `.profea-closure`. Tras verificar el handoff de cuenta con `/profea-account-resume`, delega al controlador correcto: `/profea-loop-resume` o `/profea-resume`.
