-- PROFEA A+ — Administración segura
-- Tabla admin_users + función is_current_user_admin + RLS

-- Extensión citext para comparación de emails insensible a mayúsculas
CREATE EXTENSION IF NOT EXISTS citext;

-- Tabla de administradores
CREATE TABLE IF NOT EXISTS public.admin_users (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email       citext      NOT NULL UNIQUE,
  role        text        NOT NULL DEFAULT 'admin'
                CHECK (role IN ('admin', 'superadmin')),
  is_active   boolean     NOT NULL DEFAULT true,
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Trigger updated_at (reutiliza set_updated_at de fase H)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_updated_at_admin_users ON public.admin_users;
CREATE TRIGGER set_updated_at_admin_users
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Índices
CREATE INDEX IF NOT EXISTS admin_users_email_idx  ON public.admin_users (email);
CREATE INDEX IF NOT EXISTS admin_users_active_idx ON public.admin_users (is_active);
CREATE INDEX IF NOT EXISTS admin_users_role_idx   ON public.admin_users (role);

-- RLS
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Función segura: is_current_user_admin()
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
      AND is_active = true
  );
$$;

-- Policies (DROP first for idempotency)
DROP POLICY IF EXISTS "admin_users_select_admins"      ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_insert_superadmins" ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_update_superadmins" ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_delete_superadmins" ON public.admin_users;

-- Admins pueden leer la tabla
CREATE POLICY "admin_users_select_admins"
  ON public.admin_users
  FOR SELECT
  USING (public.is_current_user_admin());

-- Solo superadmins pueden insertar
CREATE POLICY "admin_users_insert_superadmins"
  ON public.admin_users
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  );

-- Solo superadmins pueden actualizar
CREATE POLICY "admin_users_update_superadmins"
  ON public.admin_users
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  );

-- Solo superadmins pueden eliminar
CREATE POLICY "admin_users_delete_superadmins"
  ON public.admin_users
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE lower(email::text) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'superadmin'
        AND is_active = true
    )
  );
