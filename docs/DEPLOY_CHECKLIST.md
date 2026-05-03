# PROFEA — Deploy Checklist

## 1. Estado antes del deploy
- Git commit: `f42f58c` (docs: prepare controlled deploy checklist)
- Historial remoto: REPARADO — `20260307000004_messages.sql` renombrada a `20260307000006_messages.sql`, registrada via `migration repair`
- Migraciones remotas H/I/J/K: READY_FOR_PUSH — pendiente backup válido + autorización `AUTORIZO DB PUSH H-I-J-K`
- Backup: PENDING — Docker Desktop no activo (backup anterior 0 bytes)
- Build local: OK
- RLS: OK localmente, pendiente verificación remota post-push.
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
- Historial remoto: REPARADO — `20260307000004_messages.sql` → `20260307000006_messages.sql`, `migration repair` OK
- Migraciones H/I/J/K: READY_FOR_PUSH (pendiente backup + autorización)
- RLS verificado: PENDING (post-push)
- Políticas verificadas: PENDING (post-push)
- Backup generado: NO — Docker Desktop no activo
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
- Último backup: PENDING (Docker Desktop no activo — ejecutar antes de db push)
- Último commit estable: `f42f58c`
- Procedimiento: En caso de error remoto, el repair de `20260307000006` ya está aplicado. Si falla el push de H/I/J/K, no hacer reset — diagnosticar el error específico y aplicar fix idempotente.
