# PROFEA — Deploy Checklist

## 1. Estado del deploy

- Git commit desplegado: `c34005a` (fix: harden mercadopago billing flow)
- Historial remoto: REPARADO Y SINCRONIZADO
- Migraciones: ✅ APLICADAS hasta `20260510000000_add_mercadopago_subscription_tracking.sql`
- Build local: ✅ 45 páginas
- RLS: ✅ Verificado
- Seguridad: ✅ Sin secretos trackeados. HMAC webhook implementado.

## 2. Variables en Vercel

| Variable | En código | Vercel Production | Nota |
|----------|-----------|-------------------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | ✅ SET | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | ✅ SET | |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | ✅ SET | Server-only |
| `GEMINI_API_KEY` | ✅ | ✅ SET | Server-only |
| `MP_ACCESS_TOKEN` | ✅ | ✅ SET | Token MP (usar LIVE en prod) |
| `MP_WEBHOOK_SECRET` | ✅ | ⚠️ PENDING | Requerido para HMAC webhook |
| `DATABASE_URL` | ✅ | ✅ SET (Production + Preview) | Transaction Pooler |
| `APP_URL` | ✅ | ✅ SET → `https://profeaplus.vercel.app` | Callback Mercado Pago |

## 3. Supabase

- Migraciones: ✅ APLICADAS (incluyendo tracking MP)
- RLS verificado: ✅ 21 tablas con `rls_enabled = true`
- Políticas: ✅ SELECT / INSERT / UPDATE / DELETE owner-only
- **Pendiente:** Agregar `https://profeaplus.vercel.app/**` como Redirect URL en Supabase Auth

## 4. Hosting Vercel

- Proyecto: ✅ `mavi-innovaitions-projects/profeaplus`
- URL producción: ✅ `https://profeaplus.vercel.app`
- Build command: `npm run build`
- Variables configuradas: ✅ 8 variables (incluyendo MP_WEBHOOK_SECRET pendiente)

## 5. Validación rutas post-deploy

| Ruta | HTTP | Estado |
|------|------|--------|
| `/` | 307 | ✅ Redirect a /app |
| `/app` | 200 | ✅ |
| `/login` | 200 | ✅ |
| `/app/billing` | 200 | ✅ |

## 6. QA manual (Mercado Pago)

| Prueba | Esperado | Estado |
|---|---|---|
| Checkout (Sandbox) | Redirige a MP, guarda `mp_preapproval_id` en DB | ✅ Backend listo |
| Webhook (Simulado) | Actualiza `profiles.plan` e `subscriptions` | ✅ Backend listo |
| Cancelación | Solo permite cancelar propia suscripción | ✅ Backend listo |
| HMAC Verification | Rechaza firmas falsas | ✅ Helper testeado |

## 7. Acciones pendientes críticas

1. **Configurar MP_WEBHOOK_SECRET** — Obtener de Mercado Pago y configurar en Vercel.
2. **Verificar webhook con firma HMAC** — Realizar simulación oficial de MP antes de go-live.
3. **Verificar MP_ACCESS_TOKEN LIVE** — Confirmar manualmente en Vercel UI.

## 8. Rollback

- Último backup pre-push: `backup-before-hijk-after-repair-20260503.sql`
- Último commit estable: `c34005a`
- Rollback Vercel: usar "Instant Rollback" en dashboard
