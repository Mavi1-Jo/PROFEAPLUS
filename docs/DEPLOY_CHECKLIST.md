# PROFEA — Deploy Checklist

## 1. Estado del deploy

- Git commit desplegado: `3a6e99a` (chore: ignore local database backup files in git)
- Historial remoto: REPARADO Y SINCRONIZADO
- Migraciones H/I/J/K: ✅ APLICADAS (2026-05-03)
- Backup pre-push: ✅ `backup-before-hijk-after-repair-20260503.sql` (54116 bytes)
- Build local: ✅ 33 páginas
- RLS: ✅ Verificado remotamente en 5 tablas H/I/J/K
- Seguridad: ✅ Sin secretos trackeados

## 2. Variables en Vercel

| Variable | En código | Vercel Production | Nota |
|----------|-----------|-------------------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | ✅ SET | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | ✅ SET | |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | ✅ SET | Server-only |
| `GEMINI_API_KEY` | ✅ | ✅ SET | Server-only |
| `MP_ACCESS_TOKEN` | ✅ | ✅ SET | Nombre real (no MERCADO_PAGO_ACCESS_TOKEN) |
| `DATABASE_URL` | ✅ | ✅ SET (Production + Preview) | Transaction Pooler — verificado PROMPT 11.8 |
| `APP_URL` | ✅ | ✅ SET → `https://profeaplus.vercel.app` | Callback Mercado Pago |

## 3. Supabase

- Historial remoto: ✅ REPARADO Y SINCRONIZADO
- Migraciones H/I/J/K: ✅ APLICADAS (2026-05-03)
- RLS verificado: ✅ 5 tablas con `rls_enabled = true`
- Políticas: ✅ SELECT / INSERT / UPDATE / DELETE owner-only en todas
- Backup: ✅ `backup-before-hijk-after-repair-20260503.sql` (54116 bytes)
- **Pendiente:** Agregar `https://profeaplus.vercel.app/**` como Redirect URL en Supabase Auth

## 4. Hosting Vercel

- Proyecto: ✅ `mavi-innovaitions-projects/profeaplus`
- URL producción: ✅ `https://profeaplus.vercel.app`
- Build command: `npm run build`
- Variables configuradas: ✅ 7 variables (Production + Preview desde PROMPT 11.8A)
- Primer deploy: ✅ `dpl_EzHHqSjo6nx1c58dahzmf3CmSSqb`
- Deploy con env vars: ✅ `dpl_EPb5rcyfsFPzfXZQSY5iFr68fAXi`
- GitHub auto-deploy: ⚠️ PENDING — conexión GitHub falló (posible repo privado/permisos)
- Dominio personalizado: PENDING
- HTTPS: ✅ Vercel provee por defecto

## 5. Validación rutas post-deploy

| Ruta | HTTP | Estado |
|------|------|--------|
| `/` | 307 | ✅ Redirect a /app |
| `/app` | 200 | ✅ |
| `/conoce-profea` | 200 | ✅ |
| `/login` | 200 | ✅ |
| `/signup` | 200 | ✅ |
| `/app/banco-preguntas` | 200 | ✅ |
| `/app/recursos` | 200 | ✅ |
| `/app/reforzamiento` | 200 | ✅ |
| `/app/revision-pedagogica` | 200 | ✅ |
| `/app/documentos-institucionales` | 200 | ✅ |

## 6. QA manual

| Prueba | Esperado | Estado |
|---|---|---|
| Landing `/app` sin sesión | Dashboard demo, sin datos reales | PENDING validación manual |
| Login real | Redirige a /app con datos | PENDING |
| CRUD cursos | OK | PENDING |
| Banco preguntas H | OK | PENDING |
| Recursos H | OK | PENDING |
| Reforzamiento I | OK | PENDING |
| Quality checker J | OK | PENDING |
| Documentos institucionales K | OK | PENDING |
| RLS segunda cuenta | Solo ve sus datos | PENDING |
| Logout | Funciona | PENDING |

## 7. Acciones pendientes críticas

1. **Supabase Auth Redirect URL** — Agregar `https://profeaplus.vercel.app/**` en:
   - Supabase Dashboard → Authentication → URL Configuration → Redirect URLs
2. **GitHub auto-deploy** — Conectar repo en Vercel Settings → Git (requiere permisos GitHub)
3. **Mercado Pago webhook** — Configurar `https://profeaplus.vercel.app/api/payments/webhook` en panel MP
4. **Verificar MP_ACCESS_TOKEN Vercel** — Confirmar manualmente en Vercel UI si es TEST o LIVE antes de go-live
5. **HMAC webhook** — Implementar `MP_WEBHOOK_SECRET` antes de go-live con pagos reales (PROMPT 11.7)

## 8. Rollback

- Último backup pre-push: `backup-before-hijk-after-repair-20260503.sql` (54116 bytes)
- Último commit estable: `3a6e99a`
- Rollback Vercel: usar "Instant Rollback" en dashboard al deploy anterior
- No hacer reset de base de datos en producción
