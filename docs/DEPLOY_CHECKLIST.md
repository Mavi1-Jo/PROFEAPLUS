# PROFEA — Deploy Checklist

## 1. Estado antes del deploy
- Git commit: `b9321f9`
- Migraciones remotas: PENDING (Fallo controlado en push)
- Backup: PENDING (Fallo por falta de Docker Desktop local)
- Build local: OK
- RLS: OK localmente, pendiente remoto.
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
- Migraciones aplicadas: NO (Error `20260307000004_messages.sql`)
- RLS verificado: NO (Pendientes de migraciones remotas)
- Políticas verificadas: NO
- Backup generado: NO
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
- Último backup: N/A
- Último commit estable: `b9321f9`
- Procedimiento: En caso de error remoto, insertar el registro faltante de migración `20260307000004_messages` en `supabase_migrations.schema_migrations` para continuar con el push controlado.
