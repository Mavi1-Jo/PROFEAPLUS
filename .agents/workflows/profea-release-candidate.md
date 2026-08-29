# /profea-release-candidate — Stage 11 macro
1. Confirma Stage 11 y usa `profea-release-candidate`.
2. Decision Loops solo para reparaciones locales; pausa/cierra antes de clean install, Supabase CLI, staging, Preview o MercadoPago sandbox.
3. Cada acceso remoto requiere aprobación y debe ser staging/test; Production es veto.
4. Congela candidate hash, replay dinámico de todas migraciones, gates globales, QA y reconciliación Git/docs.
5. No commit/push sin autorización específica.
