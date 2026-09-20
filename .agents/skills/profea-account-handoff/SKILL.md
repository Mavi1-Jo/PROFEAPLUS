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

## Master Run Auto-Handoff
Durante un Master Run activo:
1. Ante agotamiento de cuota o rate-limit (429), el Stop Hook ejecuta automáticamente la captura de estado (`autoCaptureHandoff`), persiste el checkpoint y actualiza `CURRENT_TASK.md` con `SAFE_TO_SWITCH: true`.
2. El docente/owner cambia la cuenta en Antigravity manualmente.
3. Al reanudar en una nueva conversación, invocar `/profea-account-resume` o `node .agents/scripts/profea-loop-controller.mjs resume-master`.
4. El sistema valida la integridad de los hashes y reanuda inmediatamente el trabajo desde el cursor exacto sin requerir re-aprobación del Master Contract.

## Integración con Closure Engine y Master Run
`/profea-resume` está reservado a `.profea-closure`. Tras verificar el handoff de cuenta con `/profea-account-resume`, delega al controlador correcto: si existe Master Run activo delega a `resume-master`; de lo contrario delega a `/profea-loop-resume` o `/profea-resume`.

