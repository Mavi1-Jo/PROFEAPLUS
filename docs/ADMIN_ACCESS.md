# PROFEA A+ — Control de acceso administrador

**Versión:** v0.2.0  
**Fecha de creación:** 2026-05-07

---

## 1. Cómo funciona la seguridad admin

La protección del módulo Administración opera en **dos capas**:

### Capa 1 — Server-side (la real)

El layout `src/app/app/admin/layout.tsx` llama a `requireAdmin()` antes de renderizar cualquier página admin.

```
GET /app/admin/diagnostico
  → AdminLayout llama requireAdmin()
    → getCurrentAdminAccess()
      → Consulta tabla public.admin_users (fuente canónica)
      → Fallback: ADMIN_EMAIL_ALLOWLIST (variable server-only)
    → Si no es admin: notFound() → 404
    → Si es admin: renderiza página
```

### Capa 2 — Visual (complementaria, no suficiente)

El sidebar (`src/components/app-sidebar.tsx`) recibe `isAdmin: boolean` desde el layout server y solo muestra el grupo "Administración" si es `true`. Esta capa mejora la UX, pero **no reemplaza la protección server-side**.

---

## 2. Por qué no se usa `NEXT_PUBLIC_ADMIN_EMAILS`

Variables `NEXT_PUBLIC_*` se incluyen en el bundle JavaScript del navegador. Cualquier usuario podría inspeccionarlas con las DevTools. Usar `NEXT_PUBLIC_ADMIN_EMAILS` expondría la lista de correos admin a todos los visitantes del sitio.

La variable `ADMIN_EMAIL_ALLOWLIST` es **server-only** y nunca llega al cliente.

---

## 3. Dónde se agregan correos admin

### Fuente canónica — tabla `public.admin_users`

La forma permanente de gestionar administradores es la tabla en Supabase.

### Bootstrap / emergencia — `ADMIN_EMAIL_ALLOWLIST`

Solo para el primer acceso o situaciones de emergencia, se puede agregar la variable:

```
ADMIN_EMAIL_ALLOWLIST=admin1@tudominio.com,admin2@tudominio.com
```

En producción: agregar en Vercel → Settings → Environment Variables (sin `NEXT_PUBLIC_`).  
En local: agregar en `.env.local` (nunca commitear).

---

## 4. Agregar el primer administrador (superadmin)

Ejecutar en **Supabase → SQL Editor**:

```sql
INSERT INTO public.admin_users (email, role, is_active, notes)
VALUES ('admin@tudominio.com', 'superadmin', true, 'Bootstrap inicial')
ON CONFLICT (email) DO UPDATE
  SET role       = excluded.role,
      is_active  = excluded.is_active,
      notes      = excluded.notes;
```

---

## 5. Agregar otro administrador operacional

```sql
INSERT INTO public.admin_users (email, role, is_active, notes)
VALUES ('otro@tudominio.com', 'admin', true, 'Administrador operacional')
ON CONFLICT (email) DO UPDATE
  SET role      = excluded.role,
      is_active = excluded.is_active;
```

---

## 6. Desactivar un administrador

```sql
UPDATE public.admin_users
SET is_active = false
WHERE email = 'admin@tudominio.com';
```

---

## 7. Diferencia entre roles

| Rol | Puede leer admin_users | Puede gestionar admin_users |
|-----|----------------------|----------------------------|
| `admin` | ✅ Sí (solo lectura) | ❌ No |
| `superadmin` | ✅ Sí | ✅ Sí (insertar, actualizar, eliminar) |

---

## 8. Cómo funciona el fallback `ADMIN_EMAIL_ALLOWLIST`

El helper `src/lib/admin-access.ts` consulta primero la tabla. Si el usuario no está en la tabla y `ADMIN_EMAIL_ALLOWLIST` contiene su email, lo trata como `role: "admin"` con `source: "env"`.

Este fallback es útil para:
- Primer acceso antes de crear el primer registro en la tabla.
- Emergencias donde la tabla no está disponible.

La fuente canónica y permanente siempre debe ser la tabla.

---

## 9. Checklist de seguridad

- [ ] La ruta `/app/admin/*` está protegida por `AdminLayout` → `requireAdmin()`.
- [ ] El sidebar solo oculta visualmente — no es la seguridad real.
- [ ] Todas las páginas admin llaman `requireAdmin()` adicionalmente (doble protección).
- [ ] La tabla `admin_users` tiene RLS activado.
- [ ] La función `is_current_user_admin()` es `SECURITY DEFINER` con `search_path = public`.
- [ ] Los correos admin no se exponen en ningún componente cliente.
- [ ] No existe ninguna variable `NEXT_PUBLIC_ADMIN*` en el proyecto.
- [ ] `ADMIN_EMAIL_ALLOWLIST` solo aparece en `src/lib/admin-access.ts` y documentación.

---

## 10. Archivos clave

| Archivo | Rol |
|---------|-----|
| `supabase/migrations/20260507000000_admin_access.sql` | Tabla, función, RLS, índices |
| `src/lib/admin-access.ts` | Helper server-only: `isCurrentUserAdmin`, `requireAdmin` |
| `src/app/app/admin/layout.tsx` | Protección server-side de todas las rutas admin |
| `src/components/app-sidebar.tsx` | Sidebar con grupo Administración condicional |
| `src/app/app/layout.tsx` | Layout principal — pasa `isAdmin` al sidebar |
