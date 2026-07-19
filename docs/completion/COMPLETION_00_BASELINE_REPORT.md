# COMPLETION-00 BASELINE REPORT
Baseline status frozen.
- Repo: C:\Users\Jorge\Desktop\PROFEAPLUS\PROFEAPLUS
- Rama inicial: release/pilot-candidate-18-7
- HEAD inicial: 5fb79586c131006c0558831aaec23214a414548c
- Rama creada: completion/profea-total-20260719

## Correcciones R3
- **Consumidores activos del checkout legacy**: Anteriormente se afirmó erróneamente en resúmenes que no había consumidores. En R3 se detectó y eliminó `src/components/billing/upgrade-plan-button.tsx`. Ahora sí hay 0 consumidores activos.
- **NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT**: Anteriormente se marcó erróneamente como deprecated. En R3 se corrigió a SOLO_STAGING indicando que habilita exclusivamente el checkout moderno en Preview/STAGING.
- **Suite total ejecutada**: Anteriormente se afirmaba que se ejecutó la suite completa en base a `npm test`. En R3 se aclaró que el script original `npm test` solo corría `tsc --noEmit`. Se implementó un runner local `npm run test:local` ejecutando verdaderamente todos los `*.test.ts` por Node.
- **Legal guards comprobados conductualmente**: Anteriormente se usaban inspecciones de AST (índices de strings). En R3 se implementó un refactor para inyectar mocks controlados que verifican el orden (legal -> uso -> IA) conductualmente, permitiendo aislar el código sin fallos de Server Actions.
