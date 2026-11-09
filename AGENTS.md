# Profe A+ — instrucciones obligatorias del workspace (Antigravity Control Plane V7.0.0 Project-Aware Hardened)

Lee `docs/ANTIGRAVITY_PROFEA_CONTEXT.md`. La decisión explícita más reciente del owner prevalece sobre documentación histórica. Para navegación funcional usa `docs/agent-governance/PROFEA_MODULE_MAP.md`; para cierre, Stage viva + `profea-stage-policy.json`.

## Contrato estable
- Profe A+; Gratis + Profe A+ USD 22/mes; sin créditos/saldo/recargas/costo por operación visibles.
- Rápido / Recomendado / Avanzado.
- IA = borrador/apoyo; revisión/aprobación docente antes de persistencia pedagógica sensible.
- Owner-only, RLS, minimización PII, legal guard. Adjuntos C06 EPHEMERAL.
- MercadoPago oficial solo local/staging hasta autorización; Production bloqueada. AulaGuard observe_only/shadow/simulate sin enforcement.
- Exactamente 12 Stages históricas de certificación; nunca Stage/Prompt 13.

## Separación CERTIFICATION_STAGE vs MASTER_PHASE
- `CERTIFICATION_STAGE != MASTER_PHASE`.
- `CERTIFICATION_STAGE=12, STATUS=PASSED` es la evidencia histórica/certificada inmutable del proyecto y se preserva íntegra.
- `MASTER_PHASE` es el cursor operativo (0, 1, 2...) del Prompt Maestro continuo post-certificación. No crea Stage 13, no reinicia Stage 12 ni altera certificaciones previas.

## Master Run y Ejecución Continua
- Un único Master Goal Contract aprobado por el owner al inicio (`ONE INITIAL APPROVAL`).
- Sub-planes de fase se auto-aprueban dentro del alcance autorizado (`SUBPLAN ⊆ APPROVED_MASTER_SCOPE`).
- Transición automática entre fases con auto-checkpoints; `PHASE_COMPLETE` no detiene el Master Run.
- Watchdog de progreso (máx 3 iteraciones sin progreso / máx 3 fallos idénticos) reemplaza límites de 60m y continuaciones.
- Ante cuota/rate-limit (429): captura automática de handoff (`PAUSED_QUOTA`, `SAFE_TO_SWITCH=true`), detención limpia y reanudación automática sin re-aprobación del Master Contract.
- Commits locales de checkpoint permitidos exclusivamente vía wrapper seguro (`checkpoint-safe-commit`). Push automático estrictamente prohibido.

## Stage-aware
Todo Decision Loop de cierre usa Goal Contract schema 4 o 5 con `stageContract`. El Controller verifica Stage física, target requirement IDs y riesgo mínimo por Stage. Requisitos FULFILLED son invariantes protegidos. Stage 1 y 12 no permiten product loop; Stage 11 solo local repairs.

## Control Plane / Oracle / Writer
Control Plane y Oracle Infrastructure son read-only durante loop de producto. Solo Executor escribe Product Plane y solo `allowedFiles`. Tests existentes son oráculo por defecto; editar uno exige lista exacta preaprobada en `testMutationPolicy`.

## Evidencia
Tests oficiales por controller receipts; packets/hash para Evaluator/Security. High/critical requiere Security Review. PASS stale/autodeclarado está prohibido.

## Prohibiciones
No secretos `.env*`, Git destructivo/commit/push/merge automático no gobernado, deploy, Production, remotos, install/update de dependencias dentro de loop, migraciones antiguas editadas, test weakening, scope expansion silenciosa.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
