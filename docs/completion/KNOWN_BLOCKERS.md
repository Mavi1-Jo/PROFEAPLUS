# KNOWN BLOCKERS

## Docker No Disponible para Supabase Local
- **Fecha**: 2026-07-19
- **Impacto**: Impide la ejecución de `supabase start` y `supabase db reset`, bloqueando la validación en vivo de las políticas RLS y migraciones para COMPLETION-01R1.
- **Error Real**: `failed to inspect container health: error during connect: Get "http://%2F%2F.%2Fpipe%2FdockerDesktopLinuxEngine/v1.51/containers/supabase_db_PROFEAPLUS/json": open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.`
- **Acción requerida**: Iniciar Docker Desktop o configurar el motor Docker en el sistema anfitrión para permitir el levantamiento de la base de datos local.
