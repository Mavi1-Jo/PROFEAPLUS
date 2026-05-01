import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role client para operaciones sin sesión de usuario (webhooks, jobs).
 * No pasar por cookies ni middleware — acceso directo con service role key.
 */
export function createServiceClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false },
    }
  );
}
