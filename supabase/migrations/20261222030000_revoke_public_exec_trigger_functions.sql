-- PROFEA-966 (parte 2): handle_new_user() (disparador de auth.users) y rls_auto_enable() (disparador de eventos)
-- eran SECURITY DEFINER con EXECUTE para PUBLIC/anon/authenticated y por eso aparecian como RPC publica.
-- El privilegio EXECUTE de una funcion de disparador se comprueba al crear el disparador, no al dispararse,
-- asi que el registro de cuentas nuevas no depende de el.
-- Autorizado por el Owner (2026-12-22). Aplicado en produccion como revoke_public_exec_trigger_functions.
-- Verificado: crear un usuario sigue creando su perfil (prueba revertida) y un disparador sin EXECUTE se dispara.
-- Reversion: GRANT EXECUTE ON FUNCTION ... TO anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO service_role;
