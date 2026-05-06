# PROFEA — Guía de Variables de Entorno

**Última actualización:** 2026-05-06

---

## 1. Resumen rápido

| Archivo | Propósito | ¿Commitear? |
|---------|-----------|-------------|
| `.env.local` | Variables reales para desarrollo local | **NO — en `.gitignore`** |
| `.env.example` | Plantilla con placeholders | **SÍ — solo placeholders** |
| Vercel Environment Variables | Variables para producción/preview | Configurar en panel Vercel |

**Regla de oro:** Nunca pongas claves reales en `.env.example`, `README.md` ni en ningún archivo que se commitee a Git.

---

## 2. Variables por entorno

| Variable | Local | Vercel Production | Pública | Obligatoria | Uso |
|----------|-------|------------------|---------|-------------|-----|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local` | Vercel | Sí | Sí | Cliente Supabase en navegador |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env.local` | Vercel | Sí | Sí | Cliente Supabase en navegador |
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.local` | Vercel | **No** | Sí | Operaciones admin server-side |
| `DATABASE_URL` | `.env.local` | Vercel | **No** | Sí* | LangGraph checkpointer (informes/evaluaciones) |
| `GEMINI_API_KEY` | `.env.local` | Vercel | **No** | Sí | IA: informes, evaluaciones, recursos, banco preguntas |
| `MP_ACCESS_TOKEN` | `.env.local` | Vercel | **No** | Para billing | Mercado Pago — checkout y suscripciones |
| `APP_URL` | `.env.local` | Vercel | No | Para billing | URL base para callbacks de pago |

*`DATABASE_URL`: Si no se configura, el sistema usa `MemorySaver` (funcional, sin persistencia HITL entre reinicios serverless).

---

## 3. Cómo obtener variables de Supabase

1. Ir a [Supabase Dashboard](https://supabase.com/dashboard)
2. Seleccionar el proyecto PROFEA
3. Ir a **Project Settings → API**
4. Copiar:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** → `SUPABASE_SERVICE_ROLE_KEY`

> La `service_role` key tiene acceso total a la base de datos sin restricciones RLS. Solo usarla en server actions y nunca exponerla al cliente.

---

## 4. Cómo obtener DATABASE_URL

### 4.1 Local (conexión directa)

Puede funcionar en desarrollo local. No apta para serverless:

```
postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres
```

Obtener en: **Supabase → Project Settings → Database → Connection string → URI**

### 4.2 Producción / Vercel (Transaction Pooler — recomendado)

```
postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-REGION.pooler.supabase.com:6543/postgres?pgbouncer=true
```

Obtener en: **Supabase → Project Settings → Database → Connection pooling → URI**

**Diferencias clave:**

| Parámetro | Conexión directa | Transaction Pooler |
|-----------|-----------------|-------------------|
| Host | `db.[PROJECT_REF].supabase.co` | `aws-0-REGION.pooler.supabase.com` |
| Puerto | `5432` | `6543` |
| Usuario | `postgres` | `postgres.[PROJECT_REF]` |
| Apta serverless | No | **Sí** |
| Persistencia HITL | Sí (local) | **Sí (producción)** |

### 4.3 Caracteres especiales en la contraseña

Si la contraseña contiene caracteres especiales, deben estar URL-encoded en la cadena de conexión:

| Carácter | Encoded |
|----------|---------|
| `@` | `%40` |
| `#` | `%23` |
| `%` | `%25` |
| `+` | `%2B` |
| `/` | `%2F` |
| `:` | `%3A` |
| `!` | `%21` |

**Ejemplo:** Contraseña `Pass#word@99` → `Pass%23word%4099`

### 4.4 Formato correcto (sin comillas, sin espacios)

```
DATABASE_URL=postgresql://postgres.abc123:Pass%23word%4099@aws-0-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true
```

---

## 5. Supabase Auth — URLs de redirección

Configurar en: **Supabase Dashboard → Authentication → URL Configuration**

### Local

| Campo | Valor |
|-------|-------|
| Site URL | `http://localhost:3000` |
| Redirect URLs (agregar) | `http://localhost:3000/auth/callback` |
| Redirect URLs (agregar) | `http://localhost:3000/reset-password` |

### Producción

| Campo | Valor |
|-------|-------|
| Site URL | `https://profeaplus.vercel.app` |
| Redirect URLs (agregar) | `https://profeaplus.vercel.app/auth/callback` |
| Redirect URLs (agregar) | `https://profeaplus.vercel.app/reset-password` |
| Redirect URLs (agregar) | `https://profeaplus.vercel.app/**` |

Si se agrega dominio propio (`profea.cl`), agregar también:

```
https://www.profea.cl/auth/callback
https://www.profea.cl/reset-password
```

> Si el Site URL no coincide con el dominio de la solicitud, los correos de recuperación de contraseña fallarán silenciosamente.

---

## 6. Variables en Vercel

1. Ir a **Vercel → Project → Settings → Environment Variables**
2. Agregar cada variable para **Production** (y Preview/Development si corresponde)
3. Después de agregar o cambiar variables: hacer **Redeploy** en Vercel Deployments

| Variable | Environment | Requiere redeploy | Comentario |
|----------|-------------|-------------------|------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Production + Preview | Sí | Pública, se expone al browser |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production + Preview | Sí | Pública, se expone al browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | Sí | Solo server-side |
| `DATABASE_URL` | Production | Sí | Usar Transaction Pooler |
| `GEMINI_API_KEY` | Production | Sí | Solo server-side |
| `MP_ACCESS_TOKEN` | Production | Sí | Solo server-side |
| `APP_URL` | Production | Sí | URL base de producción |

---

## 7. Google Gemini API

- Obtener key en: [Google AI Studio](https://aistudio.google.com/) → Get API Key
- Modelo usado en PROFEA: `gemini-2.5-flash`
- Errores frecuentes:
  - **429 Too Many Requests**: cuota del free tier agotada. Solución: habilitar billing en Google Cloud o esperar reset diario.
  - **404 Not Found (models/gemini-1.5-flash)**: modelo deprecado. En PROFEA ya corregido a `gemini-2.5-flash`.
  - **401 Unauthorized**: key inválida o expirada.
- La key nunca se expone al navegador — solo se usa en server actions y nodos LangGraph.

---

## 8. Mercado Pago

- Dashboard: [developers.mercadopago.com](https://www.mercadopago.cl/developers/panel/app)
- Variables necesarias:
  - `MP_ACCESS_TOKEN`: credencial de servidor (Access Token)
  - `APP_URL`: URL base para `back_url` del checkout
- Usar credenciales de **TEST** en desarrollo, **PRODUCCIÓN** solo en deploy real con clientes.
- Webhook URL de producción: `https://profeaplus.vercel.app/api/payments/webhook`
  - Registrar en el panel de Mercado Pago cuando se active billing.
- No activar cobros reales hasta validar el flujo completo en TEST.

---

## 9. Diagnóstico de errores frecuentes

| Error | Causa probable | Solución |
|-------|---------------|---------|
| `getaddrinfo ENOTFOUND db.[ref].supabase.co` | `DATABASE_URL` apunta a conexión directa, no resoluble en serverless | Cambiar a Transaction Pooler (puerto 6543) en Vercel |
| `password authentication failed for user "postgres"` | Usuario incorrecto para Pooler (debe ser `postgres.[PROJECT_REF]`) | Corregir usuario en `DATABASE_URL` |
| `Your project's URL and Key are required` | `NEXT_PUBLIC_SUPABASE_URL` o `NEXT_PUBLIC_SUPABASE_ANON_KEY` ausentes | Verificar en Vercel → Environment Variables |
| `429 Too Many Requests` (Gemini) | Cuota del free tier de Gemini agotada | Habilitar billing en Google Cloud |
| `404 Not Found models/gemini-1.5-flash` | Modelo deprecado | Usar `gemini-2.5-flash` (ya corregido en PROFEA) |
| No llega correo de password reset | Site URL o Redirect URLs mal configurados en Supabase Auth | Verificar URL Configuration en Supabase → Authentication |
| Reset password redirige a `/app` en vez de `/reset-password` | Redirect URL no registrada en Supabase | Agregar `https://TU_DOMINIO/reset-password` en Redirect URLs |
| Login muestra "error inesperado" | Error de Supabase no mapeado | Revisar logs de Vercel → Functions → Ver error real |
| `DATABASE_URL missing` | Variable no configurada en Vercel | Agregar en Vercel → Settings → Environment Variables y redeploy |
| Informes IA fallan con `ENOTFOUND` | `DATABASE_URL` con host directo en serverless | Cambiar a Transaction Pooler. Sin Pooler, el sistema usa MemorySaver y los informes igual se generan |
| `[AI_CHECKPOINTER_FALLBACK]` en logs | `DATABASE_URL` no configurada o falla en serverless | Warning aceptable — informe se genera con MemorySaver. Configurar Pooler para persistencia HITL completa |
