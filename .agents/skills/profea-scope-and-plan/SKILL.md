---
name: profea-scope-and-plan
description: Analiza y planifica cambios no triviales de Profe A+, preservando working tree, autoridad vigente, seguridad, alcance y gates.
---
# Scope and Plan
1. Lee `docs/ANTIGRAVITY_PROFEA_CONTEXT.md` como contrato estable, no snapshot vivo.
2. Inspecciona Git, código/tests y evidencia cronológica pertinente.
3. Arbitra fuentes cuando el estado/contrato importe; no uses una fuente STALE como autoridad.
4. Produce objetivo, no-objetivos, criterios, write scope, riesgo, pruebas y migración sí/no.
5. No edites hasta aprobación del plan.
6. Si evidencia actual/contrato chocan de modo material: `HUMAN_DECISION_REQUIRED`.
7. Si el objetivo tiene 2+ slices verificables y un “done” objetivo, usa `/profea-loop-plan`; si sigue ambiguo/creativo/producto, mantén flujo humano.
