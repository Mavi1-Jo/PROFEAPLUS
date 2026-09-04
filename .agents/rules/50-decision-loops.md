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

## Stage binding
Goal Contract schema 4 debe incluir stageContract y testMutationPolicy. El Controller liga la misión a la Stage física, requisitos target y policy de regresión.
