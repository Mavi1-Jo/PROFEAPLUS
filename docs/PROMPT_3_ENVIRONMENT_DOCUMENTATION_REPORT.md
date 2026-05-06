# PROFEA — Reporte PROMPT 3: Environment Setup y Deploy Checklist

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit del fix:** ver sección 7

---

## 1. Variables detectadas en el código

| Variable | Detectada en | Pública | Requerida local | Requerida Vercel |
|----------|-------------|---------|-----------------|-----------------|
| `NEXT_PUBLIC_SUPABASE_URL` | `src/lib/supabase/client.ts`, `server.ts` | Sí | Sí | Sí |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `src/lib/supabase/client.ts`, `server.ts` | Sí | Sí | Sí |
| `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/supabase/service.ts` | No | Sí | Sí |
| `DATABASE_URL` | `src/lib/ai/graph/checkpointer.ts` | No | Recomendado | Sí (Pooler) |
| `GEMINI_API_KEY` | `src/app/actions/*.ts`, `src/lib/ai/graph/*/nodes.ts` | No | Sí | Sí |
| `MP_ACCESS_TOKEN` | `src/lib/mercadopago.ts` | No | Para billing | Para billing |
| `APP_URL` | `src/app/api/payments/checkout/route.ts` | No | Para billing | Para billing |

Variables NO detectadas en código (no necesarias):
- `MERCADO_PAGO_WEBHOOK_SECRET` — el webhook no valida firma en la implementación actual
- `NEXT_PUBLIC_MERCADO_PAGO_PUBLIC_KEY` — no se usa checkout.js
- `RESEND_API_KEY` / `EMAIL_FROM` — el email lo maneja Supabase Auth nativamente
- `NEXT_PUBLIC_SITE_URL` / `SITE_URL` — no referenciadas en código (Supabase Auth maneja redirects internamente)

---

## 2. Issue de seguridad resuelto

**El `.env.example` existente contenía credenciales reales:**
- URL y project ref de Supabase
- Anon key real (JWT completo)
- Service role key real (JWT completo) — acceso admin total
- `DATABASE_URL` con contraseña real
- `GEMINI_API_KEY` real

**Mitigación:**
- El archivo NO estaba trackeado en git (`git ls-files .env.example` devolvía vacío)
- Las credenciales no entraron al historial de commits
- El archivo fue reemplazado completamente con placeholders seguros

**Acción recomendada:**
- Considerar rotar `GEMINI_API_KEY` y `SUPABASE_SERVICE_ROLE_KEY` como medida preventiva, ya que el archivo existía localmente con valores reales sin control de versiones

---

## 3. Archivos creados/modificados

| Archivo | Estado | Descripción |
|---------|--------|-------------|
| `.env.example` | Reemplazado (sanitizado) | Solo placeholders — eliminadas todas las credenciales reales |
| `docs/ENVIRONMENT_SETUP.md` | Creado | Guía completa: variables, Supabase Auth URLs, DATABASE_URL, Gemini, Mercado Pago, diagnóstico |
| `docs/DEPLOY_ENV_CHECKLIST.md` | Creado | Checklist copiable para local y Vercel production |
| `README.md` | Actualizado | Quick start, tabla de variables, links a docs |
| `docs/PROMPT_3_ENVIRONMENT_DOCUMENTATION_REPORT.md` | Creado | Este reporte |

---

## 4. Riesgos resueltos

| Riesgo | Estado |
|--------|--------|
| `.env.example` con credenciales reales sin trackear | ✅ Sanitizado |
| Sin documentación de DATABASE_URL Pooler vs Directo | ✅ Documentado con tabla, ejemplos y encoding |
| Sin documentación de Supabase Auth redirect URLs | ✅ Documentado para local y producción |
| Sin checklist de deploy | ✅ `docs/DEPLOY_ENV_CHECKLIST.md` creado |
| README genérico de create-next-app | ✅ Reemplazado con documentación real de PROFEA |
| Sin diagnóstico de errores frecuentes | ✅ Tabla en `docs/ENVIRONMENT_SETUP.md` sección 9 |

---

## 5. Qué debe configurar el usuario manualmente

### En Supabase Dashboard → Authentication → URL Configuration
- Site URL: `https://profeaplus.vercel.app`
- Redirect URLs: agregar `/auth/callback`, `/reset-password`, `/**`

### En Vercel → Project → Settings → Environment Variables
- Las 7 variables de la tabla de la sección 2
- Especialmente `DATABASE_URL` con Transaction Pooler (puerto 6543)
- Redeploy después de cambiar variables

### En Google AI Studio
- Verificar que `GEMINI_API_KEY` tenga billing habilitado si se supera el free tier

### En Mercado Pago
- Registrar webhook URL cuando se active billing en producción

---

## 6. Validaciones

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 33 rutas compiladas |

---

## 7. Seguridad

| Ítem | Estado |
|------|--------|
| `.env.local` trackeado | No ✅ |
| `supabase/.temp/` trackeado | No ✅ |
| Secretos hardcodeados en `src/` | Ninguno ✅ |
| `.env.example` con solo placeholders | Sí ✅ (sanitizado) |
| Credenciales en `docs/` | No ✅ (solo formatos genéricos con `[PASSWORD]`, `TU_PROJECT_REF`) |
