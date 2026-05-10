# PROFEA A+ — PROMPT 11.8A: Auditoría Vercel Environment Variables

**Fecha:** 2026-05-09  
**Estado:** ✅ Ejecutado  
**Proyecto Vercel:** mavi-innovaitions-projects/profeaplus

---

## 1. Objetivo

Auditar si las variables de entorno en Vercel están correctamente nombradas, alineadas con el código real y configuradas para todos los ambientes necesarios. Sin mostrar valores. Sin modificar Vercel automáticamente.

---

## 2. Variables usadas por el código

| Variable | Client/Server | Obligatoria | Archivos clave |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Público (cliente + servidor) | ✅ Sí | `supabase/client.ts`, `server.ts`, `middleware.ts`, `service.ts`, `auth/callback` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Público (cliente + servidor) | ✅ Sí | `supabase/client.ts`, `server.ts`, `middleware.ts`, `auth/callback`, `system-health.ts` |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only | ✅ Sí | `supabase/service.ts` (service client para webhooks/admin) |
| `DATABASE_URL` | Server-only | ✅ Sí | `lib/ai/graph/checkpointer.ts` (LangGraph), `system-health.ts` |
| `GEMINI_API_KEY` | Server-only | ✅ Sí | 10 Server Actions + 4 LangGraph nodes |
| `MP_ACCESS_TOKEN` | Server-only | ✅ Sí | `lib/mercadopago.ts`, `system-health.ts` |
| `APP_URL` | Server-only | ✅ Sí | `api/payments/checkout/route.ts` (Mercado Pago back_url) |
| `ADMIN_EMAIL_ALLOWLIST` | Server-only | ⚠️ Opcional | `lib/admin-access.ts` (fallback de emergencia si DB admin vacía) |
| `NODE_ENV` | Incorporado Next.js | automático | — |
| `VERCEL_ENV` | Incorporado Vercel | automático | `system-health.ts` (solo diagnóstico) |

---

## 3. Variables en .env.example

| Variable en .env.example | Usada en código | Observación |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Correcta |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Correcta |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Correcta |
| `DATABASE_URL` | ✅ | Correcta. Incluye instrucciones de pooler para Vercel |
| `GEMINI_API_KEY` | ✅ | Correcta |
| `MP_ACCESS_TOKEN` | ✅ | Correcta |
| `APP_URL` | ✅ | Correcta |
| `ADMIN_EMAIL_ALLOWLIST` | ✅ en código | ❌ **No documentada en .env.example** |
| `GEMINI_MODEL` | ❌ no usada | Existe en .env.local local (length 16) pero `process.env.GEMINI_MODEL` no aparece en código — modelo hardcodeado en archivos |

---

## 4. Variables locales detectadas (.env.local) — solo nombres y longitud, sin valores

| Variable | Estado | Longitud | Observación |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | SET | 40 | Formato correcto (`https://...supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | SET | 208 | Longitud típica de JWT Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | SET | 219 | Longitud típica de JWT service_role |
| `DATABASE_URL` | SET | 107 | Longitud consistente con pooler URI |
| `GEMINI_API_KEY` | SET | 39 | Longitud típica de Gemini key |
| `MP_ACCESS_TOKEN` | SET | 41 | Longitud típica de MP token |
| `APP_URL` | SET | 21 | Probablemente `http://localhost:3000` |
| `GEMINI_MODEL` | SET | 16 | Probablemente `gemini-2.5-flash` — **no usada en código** |

---

## 5. Variables Vercel detectadas — solo nombres, sin valores

| Variable | Production | Preview | Development | Estado |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ Encrypted | ❌ FALTA | ❌ FALTA | ⚠️ Solo Production |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ Encrypted | ❌ FALTA | ❌ FALTA | ⚠️ Solo Production |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Encrypted | ❌ FALTA | ❌ FALTA | ⚠️ Solo Production |
| `DATABASE_URL` | ✅ Encrypted | ❌ FALTA | ❌ FALTA | ⚠️ Solo Production |
| `GEMINI_API_KEY` | ✅ Encrypted | ❌ FALTA | ❌ FALTA | ⚠️ Solo Production |
| `MP_ACCESS_TOKEN` | ✅ Encrypted | ❌ FALTA | ❌ FALTA | ⚠️ Solo Production |
| `APP_URL` | ✅ Encrypted | ❌ FALTA | ❌ FALTA | ⚠️ Solo Production |
| `ADMIN_EMAIL_ALLOWLIST` | ❌ FALTA | ❌ FALTA | ❌ FALTA | ❌ No configurada |
| `ANON_KEY` | ❌ No detectada en CLI | — | — | Ver §7 |

**Total en Vercel:** 7 variables, todas Production-only.

---

## 6. Variables faltantes

### Por ambiente

| Variable | Ambiente faltante | Riesgo |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Preview, Development | Alto: previews totalmente rotas |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Preview, Development | Alto: previews totalmente rotas |
| `SUPABASE_SERVICE_ROLE_KEY` | Preview, Development | Alto: service client no funciona en preview |
| `DATABASE_URL` | Preview, Development | Alto: LangGraph checkpointer no funciona en preview |
| `GEMINI_API_KEY` | Preview, Development | Alto: toda la IA falla en preview |
| `MP_ACCESS_TOKEN` | Preview, Development | Alto: pagos no funcionan en preview |
| `APP_URL` | Preview, Development | Medio: back_url de Mercado Pago incorrecto |
| `ADMIN_EMAIL_ALLOWLIST` | Production, Preview, Development | Bajo: código cae back a DB — funciona si hay admin en tabla |

### Resumen

| Contexto | Estado |
|---|---|
| Producción | ✅ 7/8 variables necesarias. Falta `ADMIN_EMAIL_ALLOWLIST` (opcional) |
| Preview deployments | ❌ 0 variables configuradas — completamente rotos |
| Development Vercel | ❌ 0 variables — no aplica (se usa .env.local local) |

---

## 7. Variables sospechosas

| Variable | Motivo | Acción recomendada |
|---|---|---|
| `ANON_KEY` (mencionada por usuario) | No visible en `vercel env ls` CLI. Si existe en la interfaz web con valor `sk_live_...`, es un error grave: `sk_live_*` es un token de Stripe/proveedor de pago, NO una Supabase anon key | Verificar en Vercel web → Project Settings → Environment Variables. Si existe: **eliminarla**. El valor `sk_live_...` pertenece a otra variable. |
| `GEMINI_MODEL` (en .env.local) | Existe localmente pero el modelo está hardcodeado en el código. No se usa como `process.env.GEMINI_MODEL` | No agregar a Vercel. Limpiar de .env.local si no sirve |
| Preview/Development vacíos | No es una variable incorrecta sino un ambiente sin configurar | Copiar variables de Production a Preview (ver §8) |

**Nota sobre `ANON_KEY`:** La Supabase anon key real es un JWT largo (comienza con `eyJ`, ~208 chars). Si el usuario vio en Vercel una variable llamada `ANON_KEY` con un valor que comienza `sk_live_`, ese valor es probablemente el `MP_ACCESS_TOKEN` u otro token de pago guardado con el nombre incorrecto. Hay que identificar a qué proveedor corresponde el `sk_live_...` y reasignarlo a la variable correcta.

---

## 8. Corrección manual requerida en Vercel

### Prioridad 1 — Verificar y limpiar ANON_KEY (si existe)

1. Ir a Vercel → Project → Settings → Environment Variables.
2. Buscar cualquier variable llamada `ANON_KEY` o similar que no esté en la lista del §5.
3. Verificar el valor (si lo muestra parcialmente): ¿empieza con `eyJ` (JWT)? Es anon key. ¿Empieza con `sk_live_`? Es token de pago.
4. Si existe `ANON_KEY` con valor `sk_live_...`: **eliminarla**. El valor correcto de `MP_ACCESS_TOKEN` ya debe estar en Vercel (aparece en el CLI).
5. Si `ANON_KEY` tiene valor `eyJ...`: es la anon key de Supabase puesta con el nombre incorrecto. Crear `NEXT_PUBLIC_SUPABASE_ANON_KEY` con ese valor y eliminar `ANON_KEY`.

### Prioridad 2 — Agregar variables a ambiente Preview

Para cada una de las 7 variables configuradas en Production, duplicarlas para Preview:

1. Ir a Vercel → Project → Settings → Environment Variables.
2. Hacer clic en cada variable existente.
3. En el campo "Environments", agregar ✓ Preview.
4. Guardar.

Variables a agregar en Preview:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- `GEMINI_API_KEY`
- `MP_ACCESS_TOKEN`
- `APP_URL` → cambiar el valor para Preview a la URL de preview de Vercel (o usar `VERCEL_URL` automático)

### Prioridad 3 — Agregar ADMIN_EMAIL_ALLOWLIST (si se necesita)

Solo si no hay admins en la tabla `admin_users` de Supabase:

```
ADMIN_EMAIL_ALLOWLIST = tu_email@dominio.com
```

- Sensitive: SÍ
- Ambientes: Production, Preview

### Prioridad 4 — Redeploy

Después de cualquier cambio en variables:

1. Ir a Vercel → Deployments.
2. Seleccionar el último deployment fallido o el actual.
3. Hacer clic en "Redeploy" o crear un nuevo commit trigger.

---

## 9. Riesgos si no se corrige

| Riesgo | Impacto |
|---|---|
| Preview deployments sin variables | Cualquier deployment de rama o PR falla con error de conexión. Impide QA sobre branches antes de merge |
| `ANON_KEY` con valor incorrecto | Si existe con `sk_live_...` y el código en algún momento lo lee, comportamiento indefinido |
| `ADMIN_EMAIL_ALLOWLIST` faltante | Si la tabla `admin_users` está vacía, nadie puede acceder como admin en producción |
| `APP_URL` no configurado en Preview | Webhooks de Mercado Pago no pueden redirigir correctamente en pruebas |

---

## 10. Actualizar .env.example

Se recomienda agregar `ADMIN_EMAIL_ALLOWLIST` a `.env.example` para que futuros desarrolladores sepan que existe:

```bash
# ------------------------------------------------------------
# Admin bootstrap — opcional si admin_users está configurado en DB
# Server-only. NUNCA usar NEXT_PUBLIC_.
# ------------------------------------------------------------
# ADMIN_EMAIL_ALLOWLIST=admin@tudominio.com
```

---

## 11. Próximo paso

**PROMPT 11.8** — Verificar `DATABASE_URL` en Vercel (formato pooler correcto para LangGraph) después de confirmar que las variables están en orden.

*Generado por PROMPT 11.8A — 2026-05-09*
