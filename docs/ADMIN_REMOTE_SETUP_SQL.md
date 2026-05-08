# PROFEA A+ — Setup remoto del módulo Administración

**Versión:** v0.2.0  
**Fecha:** 2026-05-07  
**Aplica a:** Supabase remoto (producción/piloto)

---

## Por qué NO se usa `npx supabase db push`

La migración `supabase/migrations/20260507000000_admin_access.sql` está guardada en el repositorio
como referencia del estado objetivo, pero **no se aplica con `db push`** porque:

1. La migración anterior `20260307000004_messages.sql` tiene una política RLS con nombre duplicado
   que causa un error irrecuperable al ejecutar `db push` de forma completa.
2. `db push` aplica **todas** las migraciones pendientes en secuencia — no se puede saltar una.
3. El SQL del módulo admin es 100 % idempotente: se puede ejecutar directamente en
   **Supabase → SQL Editor** sin riesgo de romper otras tablas.

---

## PASO 1 — Aplicar el SQL en Supabase SQL Editor

Ir a: **Supabase Dashboard → SQL Editor → New query**

Copiar y ejecutar el bloque completo:

```sql
-- ============================================================
-- PROFEA A+ — Módulo Administración (idempotente)
-- Ejecutar en: Supabase → SQL Editor
-- Seguro para re-ejecutar: usa IF NOT EXISTS / OR REPLACE
-- ============================================================

-- 1. Extensión citext (emails insensibles a mayúsculas)
CREATE EXTENSION IF NOT EXISTS citext;

-- 2. Tabla admin_users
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

-- 3. Función set_updated_at (idempotente — OR REPLACE)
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

-- 4. Trigger updated_at para admin_users
DROP TRIGGER IF EXISTS set_updated_at_admin_users ON public.admin_users;
CREATE TRIGGER set_updated_at_admin_users
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Índices
CREATE INDEX IF NOT EXISTS admin_users_email_idx  ON public.admin_users (email);
CREATE INDEX IF NOT EXISTS admin_users_active_idx ON public.admin_users (is_active);
CREATE INDEX IF NOT EXISTS admin_users_role_idx   ON public.admin_users (role);

-- 6. RLS
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- 7. Función de control de acceso (SECURITY DEFINER — no expone datos)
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

-- 8. Políticas RLS (idempotentes — DROP IF EXISTS antes de CREATE)
DROP POLICY IF EXISTS "admin_users_select_admins"       ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_insert_superadmins"  ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_update_superadmins"  ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_delete_superadmins"  ON public.admin_users;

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
```

**Resultado esperado:** `Success. No rows returned.`

---

## PASO 2 — Insertar el primer administrador (superadmin)

En una **nueva query** en SQL Editor, ejecutar reemplazando `TU_EMAIL_ADMIN@DOMINIO.COM`:

```sql
-- Reemplaza TU_EMAIL_ADMIN@DOMINIO.COM con tu correo real antes de ejecutar.
-- Este bloque es idempotente: si el email ya existe, actualiza el rol.
INSERT INTO public.admin_users (email, role, is_active, notes)
VALUES ('TU_EMAIL_ADMIN@DOMINIO.COM', 'superadmin', true, 'Bootstrap inicial')
ON CONFLICT (email) DO UPDATE
  SET role      = excluded.role,
      is_active = excluded.is_active,
      notes     = excluded.notes;
```

> **IMPORTANTE:** `role` debe ser `'admin'` o `'superadmin'`. Cualquier otro valor falla el CHECK.

---

## PASO 3 — Verificar el insert

```sql
SELECT id, email, role, is_active, created_at
FROM public.admin_users
ORDER BY created_at DESC;
```

Debe devolver al menos 1 fila con el correo recién insertado.

---

## PASO 4 — Configurar `ADMIN_EMAIL_ALLOWLIST` en Vercel (opcional, bootstrap)

Esta variable es el fallback de emergencia si la tabla falla. Es **server-only** — nunca usar
el prefijo `NEXT_PUBLIC_`.

1. Ir a: **Vercel → PROFEA A+ → Settings → Environment Variables**
2. Agregar variable:
   - **Name:** `ADMIN_EMAIL_ALLOWLIST`
   - **Value:** `tu_correo@dominio.com` (sin comillas; múltiples separados por coma)
   - **Environment:** Production + Preview (NO Expo / Browser)
3. Guardar y hacer **Redeploy** para que tome efecto.

> Una vez que el correo está en la tabla `admin_users`, esta variable ya no es necesaria.
> Puede dejarse como respaldo de emergencia.

---

## PASO 5 — Verificar acceso admin en producción

1. Iniciar sesión en `https://profeaplus.vercel.app` con el correo admin.
2. Comprobar que el grupo **Administración** aparece en el sidebar (con candado amber).
3. Navegar a `/app/admin/diagnostico` — debe cargar sin 404.
4. Cerrar sesión e intentar acceder a `/app/admin/diagnostico` sin login — debe devolver 404.
5. Iniciar sesión con una cuenta **no admin** — el grupo Administración no debe aparecer.
6. Intentar navegar directamente a `/app/admin/diagnostico` con cuenta no admin — debe devolver 404.

---

## Seguridad del módulo

| Capa | Mecanismo | Qué protege |
|------|-----------|-------------|
| Server-side real | `requireAdmin()` en `AdminLayout` + cada página | Bloquea peticiones HTTP no autorizadas |
| Visual complementaria | `isAdmin` prop en `AppSidebar` | Oculta menú en UI (no suficiente solo) |
| RLS en DB | Políticas `admin_users_*` | Protege lectura/escritura de la tabla |
| Función SECURITY DEFINER | `is_current_user_admin()` | Evita escalada de privilegios vía RLS |
| Env server-only | `ADMIN_EMAIL_ALLOWLIST` sin NEXT_PUBLIC | Correos admin nunca en bundle JS |

---

## Agregar administradores adicionales

```sql
-- Administrador operacional (solo lectura de admin_users)
INSERT INTO public.admin_users (email, role, is_active, notes)
VALUES ('otro@dominio.com', 'admin', true, 'Administrador operacional')
ON CONFLICT (email) DO UPDATE
  SET role      = excluded.role,
      is_active = excluded.is_active;

-- Desactivar un administrador sin eliminarlo
UPDATE public.admin_users
SET is_active = false
WHERE email = 'correo@dominio.com';
```

---

## Archivos relacionados

| Archivo | Rol |
|---------|-----|
| `supabase/migrations/20260507000000_admin_access.sql` | Referencia del estado objetivo (no ejecutar con db push) |
| `src/lib/admin-access.ts` | Helper server-only con `requireAdmin()` |
| `src/app/app/admin/layout.tsx` | Protección server-side de todas las rutas `/app/admin/*` |
| `src/components/app-sidebar.tsx` | Grupo Administración condicional en sidebar |
| `src/app/app/layout.tsx` | Pasa `isAdmin` al sidebar desde el server |
| `docs/ADMIN_ACCESS.md` | Documentación de arquitectura de acceso admin |
