# Antigravity Account — protocolo Profe A+

- Mantener Auto Rotate y Auto Switch desactivados.
- Nunca leer/modificar almacenamiento interno, cookies, sesiones o credenciales de la extensión.
- Cambiar de cuenta solo manualmente.
- Antes del cambio: pausar Decision Loop si existe, esperar cero subagentes/comandos activos y ejecutar `/profea-handoff`.
- Cambiar únicamente después de `SAFE_TO_SWITCH_ACCOUNT`.
- En la cuenta nueva: conversación nueva → `/profea-account-resume`; después `/profea-loop-resume` si había Decision Loop pausado o `/profea-resume` si estaba interrumpido el Closure Engine.
- No ejecutar dos cuentas/agentes escritores simultáneamente sobre el mismo working tree.
- Cuota/rate limit: Stop Hook pausa el loop; nunca hace fallback automático a otra cuenta.

- `/profea-resume` pertenece al Closure Engine macro; no se reutiliza como handoff genérico de cuenta.
- Nunca mantener activos simultáneamente Closure Engine y Decision Loop como escritores sobre el mismo working tree.
