---
name: profea-decision-loop
description: Decision Loops Control Plane V7.0.0 con aprobación humana del Goal Contract, Control Plane inmutable, Executor único, receipts deterministas y reviews packet-bound.
---
# Profe A+ Decision Loop Control Plane V7.0.0
1. Arbitrar fuentes y crear Goal Contract.
2. `init` → PENDING; owner aprueba SHA256 exacto.
3. Planner read-only; Executor único writer de exact allowedFiles.
4. Control Plane y Oracle Infrastructure congelados por doble barrera Guard + runtime hash.
5. Controller verify ejecuta gates y genera receipts; no npm/npx directo.
6. Evaluator fresco usa packet ciego; PASS ligado packetId/packetSha/contentHash. High/critical añade Security Reviewer.
7. FAIL→repair; segundo fallo idéntico→root cause; tercero→STOP. REPLAN aditivo y acotado.
8. FinalVerify + reviews frescos → LOOP_COMPLETE micro. Closure Engine macro avanza Stages.
