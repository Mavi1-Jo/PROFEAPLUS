-- PROFEA-966: dos funciones SECURITY DEFINER de administracion de IA eran ejecutables por anon/authenticated
-- (via /rest/v1/rpc) y solo validaban el UUID de administrador enviado por quien llama.
-- Se restringe EXECUTE al rol de servicio, que es el cliente que usan los repositorios
-- (portfolio-repository.ts y routing-repository.ts crean createServiceClient() por defecto).
-- Autorizado por el Owner (2026-12-22). Aplicado en produccion como revoke_public_exec_ai_admin_rpcs.
-- Reversion: GRANT EXECUTE ON FUNCTION ... TO anon, authenticated;
REVOKE ALL ON FUNCTION public.set_safe_mode_atomic_rpc(text, boolean, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_safe_mode_atomic_rpc(text, boolean, uuid, text, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.create_authorized_routing_assignment_rpc(
  text, integer, text, uuid, uuid, timestamp with time zone, uuid, timestamp with time zone, uuid, text, text, jsonb, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_authorized_routing_assignment_rpc(
  text, integer, text, uuid, uuid, timestamp with time zone, uuid, timestamp with time zone, uuid, text, text, jsonb, text
) TO service_role;
