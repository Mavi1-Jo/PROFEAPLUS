# PROFEA — Deploy Checklist

## 1. Estado antes del deploy
- Git commit: `035ecb9` (docs: repair remote migration history for duplicate timestamp 20260307000004)
- Historial remoto: REPARADO — `20260307000004_messages.sql` → `20260307000006_messages.sql`, `migration repair` OK
- Migraciones remotas H/I/J/K: **APLICADAS** — `db push` OK (2026-05-03)
- Backup: OK — `backup-before-hijk-after-repair-20260503.sql` (54116 bytes)
- Build local: OK — 33 páginas
- RLS: OK — verificado remotamente, todas las tablas H/I/J/K con `rls_enabled = true`
- Seguridad: OK

## 2. Variables requeridas
| Variable | Requerida | Ambiente | Estado |
|----------|-----------|----------|--------|
| NEXT_PUBLIC_SUPABASE_URL | Sí | Hosting | PENDING |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Sí | Hosting | PENDING |
| SUPABASE_SERVICE_ROLE_KEY | Sí | Hosting | PENDING |
| GEMINI_API_KEY | Sí | Hosting | PENDING |
| MERCADO_PAGO_ACCESS_TOKEN | Sí | Hosting | PENDING |
| MERCADO_PAGO_WEBHOOK_SECRET | Sí | Hosting | PENDING |
| NEXT_PUBLIC_APP_URL | Sí | Hosting | PENDING |

## 3. Supabase
- Historial remoto: REPARADO Y SINCRONIZADO — todos los timestamps locales = remotos
- Migraciones H/I/J/K: **APLICADAS** (2026-05-03)
- RLS verificado: ✅ — 5 tablas H/I/J/K con `rls_enabled = true`
- Políticas verificadas: ✅ — SELECT / INSERT / UPDATE / DELETE owner-only en todas
- Backup generado: ✅ — `backup-before-hijk-after-repair-20260503.sql` (54116 bytes)
- Storage/buckets si aplica: N/A
- Edge functions si aplica: N/A

## 4. Hosting / Vercel
- Proyecto creado: PENDING
- Variables agregadas: PENDING
- Build command: `npm run build`
- Output: `.next`
- Node version: `20.x`
- Dominio: PENDING
- Redirect URLs Supabase Auth: PENDING
- Mercado Pago webhook URL: PENDING
- HTTPS: PENDING

## 5. Pruebas post-deploy
| Prueba | Esperado | Estado |
|---|---|---|
| Landing | 200 | PENDING |
| App pública | 200 | PENDING |
| Login | OK | PENDING |
| CRUD cursos | OK | PENDING |
| Banco preguntas | OK | PENDING |
| Recursos | OK | PENDING |
| Reforzamiento | OK | PENDING |
| Quality checker | OK | PENDING |
| Documentos institucionales | OK | PENDING |
| RLS segunda cuenta | OK | PENDING |
| Logout | OK | PENDING |

## 6. Rollback
- Último backup pre-push: `backup-before-hijk-after-repair-20260503.sql` (54116 bytes)
- Último commit estable: `035ecb9`
- Procedimiento: Si hay problemas post-deploy, contactar con Supabase. No hacer reset en producción. Usar backup para referencia de esquema.
