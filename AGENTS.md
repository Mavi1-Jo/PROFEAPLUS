# Profe A+ — instrucciones obligatorias del workspace (Antigravity Control Plane V7.0.0 Project-Aware Hardened)

Lee `docs/ANTIGRAVITY_PROFEA_CONTEXT.md`. La decisión explícita más reciente del owner prevalece sobre documentación histórica. Para navegación funcional usa `docs/agent-governance/PROFEA_MODULE_MAP.md`; para cierre, Stage viva + `profea-stage-policy.json`.

## Contrato estable
- Profe A+; Gratis + Profe A+ USD 22/mes; sin créditos/saldo/recargas/costo por operación visibles.
- Rápido / Recomendado / Avanzado.
- IA = borrador/apoyo; revisión/aprobación docente antes de persistencia pedagógica sensible.
- Owner-only, RLS, minimización PII, legal guard. Adjuntos C06 EPHEMERAL.
- MercadoPago oficial solo local/staging hasta autorización; Production bloqueada. AulaGuard observe_only/shadow/simulate sin enforcement.
- Exactamente 12 Stages; nunca Stage/Prompt 13.

## Stage-aware
Todo Decision Loop de cierre usa Goal Contract schema 4 con `stageContract`. El Controller verifica Stage física, target requirement IDs y riesgo mínimo por Stage. Requisitos FULFILLED son invariantes protegidos. Stage 1 y 12 no permiten product loop; Stage 11 solo local repairs.

## Control Plane / Oracle / Writer
Control Plane y Oracle Infrastructure son read-only durante loop. Solo Executor escribe Product Plane y solo `allowedFiles`. Tests existentes son oráculo por defecto; editar uno exige lista exacta preaprobada en `testMutationPolicy`.

## Evidencia
Tests oficiales por controller receipts; packets/hash para Evaluator/Security. High/critical requiere Security Review. PASS stale/autodeclarado está prohibido.

## Prohibiciones
No secretos `.env*`, Git destructivo/commit/push/merge automático, deploy, Production, remotos, install/update de dependencias dentro de loop, migraciones antiguas editadas, test weakening, scope expansion silenciosa.
