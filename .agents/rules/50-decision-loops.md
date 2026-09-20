# Decision Loops — Profe A+ Control Plane V7.0.0

Aplicar cuando exista `.profea-loop/state.json` activo o se invoque `/profea-loop-*`.

## Separación de planos obligatoria
**Control Plane**: `.agents/**`, `.profea-closure/**`, `tools/profea-closure/**`, `docs/agent-governance/**`, `docs/agent-loops/**`, `AGENTS.md` y docs Antigravity. Durante un Decision Loop de producto es **read-only absoluto**. No puede aparecer en `writeRoots` ni `allowedFiles`.

**Oracle Infrastructure**: `local-test-manifest.json`, `package.json`, `package-lock.json`, `vitest.config.*`, `playwright.config.*`. Se congela al iniciar un loop; cualquier drift detiene `ORACLE_DRIFT_DETECTED`.

**Product Plane**: solo el Executor puede escribir y únicamente los `allowedFiles` exactos aprobados.

## Topología
ORQUESTADOR → PLANEADOR → EJECUTOR → CONTROLLER VERIFY → EVALUADOR. High/critical añade SECURITY REVIEW. `LOOP_COMPLETE` no avanza la Stage macro.

## Aprobación humana del Goal Contract
`init` deja `approval=PENDING`. `begin` está bloqueado hasta `approve-plan --plan-sha256 <hash>`. El Guard marca `approve-plan` como `force_ask`; cambiar un byte del plan invalida la aprobación.

## Evidencia y reviews
- Todo gate oficial corre por `controller verify` / `final-verify`; no ejecutar npm/npx tests directamente durante loop.
- Cada receipt incluye tiempos, exitCode, hashes stdout/stderr, failureSignature y contentHash probado.
- `evaluator-packet` emite `packetId + packetSha256`; `evaluate`/`final-review` no aceptan PASS sin packet fresco del mismo contentHash.
- Si la plataforma identifica al subagente, solo el reviewer correcto puede registrar PASS. Si no expone identidad confiable, PASS requiere confirmación humana (`force_ask`).
- High/critical: standard PASS antes de security PASS.

## Anti-cheating
Bloquear: control-plane write, oracle drift, archivos fuera de allowedFiles, migración existente, test deletion, reducción de casos/assertions, nuevos skip/only/todo/expect(true)/@ts-ignore/@ts-expect-error, evidencia stale, auto-certificación sin packet.

## Anti-loop
Primer fallo: repair permitido. Segundo fallo idéntico: `ROOT_CAUSE_REQUIRED`. Tercer fallo idéntico: `REPEATED_FAILURE_STRATEGY_BLOCKED`. Máximo de repairs/replans/riesgo según Goal Contract. No repetir estrategia fingerprint.

## Closure Engine macro
`.profea-closure` + `tools/profea-closure` controlan las 12 Stages. Un Decision Loop nunca los modifica ni ejecuta `finish-stage`. Si cambia la Stage parent: `PARENT_CLOSURE_CHANGED`.

No commits automáticos, merge, deploy, red, Production, cambio automático de cuenta ni instalación de dependencias dentro de loop.

## Master Run y Ejecución Continua
Cuando exista `masterRunActive=true` en `.profea-loop/master-run.json`:
- **Una única aprobación humana inicial**: El Master Goal Contract se aprueba una sola vez al inicio (`ONE INITIAL APPROVAL`).
- **Auto-aprobación de sub-planes**: Los sub-planes generados para cada fase se auto-aprueban automáticamente siempre que `subplan.allowedFiles ⊆ masterContract.scope`. Si se detecta expansión de alcance no autorizada (`SUBPLAN_OUTSIDE_MASTER_SCOPE`), el Guard fuerza aprobación humana (`force_ask`).
- **Auto-avance de fases**: Al finalizar una fase (`PHASE_COMPLETE`), se genera un checkpoint persistido y el Stop Hook avanza automáticamente a la siguiente fase sin detener la ejecución. `LOOP_COMPLETE` de una fase no es el estado terminal del Master Run.
- **Watchdog de progreso**: Sustituye el timeout de 60 minutos y los topes arbitrarios de continuaciones. Solo se detiene si se registran 3 iteraciones consecutivas sin progreso medible o 3 fallos idénticos consecutivos (`PROGRESS_WATCHDOG_TRIPPED`).
- **Auto-Handoff por cuota (429)**: Al detectar agotamiento de cuota o rate limit, el sistema captura automáticamente el estado Git y de trabajo, escribe `CURRENT_TASK.md`, marca `SAFE_TO_SWITCH=true` y detiene limpiamente. El reingreso tras cambio de cuenta/modelo reanuda desde el cursor exacto sin re-aprobación del contrato.
- **Safe Commits**: Los commits locales de checkpoint dentro del Master Run se ejecutan exclusivamente mediante el wrapper seguro `checkpoint-safe-commit`, verificando ausencia de secretos y de cambios a Production.

## Stage binding
Goal Contract schema 4 o 5 debe incluir stageContract y testMutationPolicy. El Controller liga la misión a la Stage física, requisitos target y policy de regresión.

