# Supabase y RLS — Profe A+

Aplicar a `supabase/**`, Server Actions, API routes y acceso a datos.

- Toda entidad de usuario debe ser owner-scoped y tener RLS.
- Verificar aislamiento cross-tenant, no solo el happy path.
- No usar service role para eludir ownership en flujos de usuario.
- No editar migraciones antiguas aplicadas; crear una nueva con timestamp.
- Evitar DROP/RENAME destructivo salvo plan de compatibilidad aprobado.
- Cambios sensibles requieren tests SQL/RLS o evidencia focal equivalente.
- No conectar ni mutar Production.
- MCP de Supabase, si existe, debe apuntar solo a staging y comenzar read-only.
