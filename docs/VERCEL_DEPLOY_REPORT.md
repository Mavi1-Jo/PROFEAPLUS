# PROFEA — Vercel Deploy Report

**Fecha:** 2026-05-03
**Ejecutado por:** PROMPT 9
**Rama desplegada:** `main`
**Commit desplegado:** `3a6e99a` (chore: ignore local database backup files in git)

---

## 1. Hosting

| Ítem | Valor |
|------|-------|
| Proveedor | Vercel |
| Proyecto | `mavi-innovaitions-projects/profeaplus` |
| Framework detectado | Next.js |
| Build command | `npm run build` |
| Install command | `npm install` |
| Región de build | Washington D.C., USA (East) — iad1 |

---

## 2. URLs

| Ítem | URL |
|------|-----|
| **Producción (alias estable)** | `https://profeaplus.vercel.app` |
| Deploy ID | `dpl_EPb5rcyfsFPzfXZQSY5iFr68fAXi` |
| Deploy URL específica | `https://profeaplus-9frdv5oz6-mavi-innovaitions-projects.vercel.app` |
| Inspector | `https://vercel.com/mavi-innovaitions-projects/profeaplus/EPb5rcyfsFPzfXZQSY5iFr68fAXi` |

---

## 3. Variables de entorno configuradas

| Variable | Entorno | Estado |
|----------|---------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | Production | ✅ SET (Encrypted) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | ✅ SET (Encrypted) |
| `SUPABASE_SERVICE_ROLE_KEY` | Production | ✅ SET (Encrypted) |
| `GEMINI_API_KEY` | Production | ✅ SET (Encrypted) |
| `MP_ACCESS_TOKEN` | Production | ✅ SET (Encrypted) |
| `DATABASE_URL` | Production | ✅ SET (Encrypted) |
| `APP_URL` | Production | ✅ `https://profeaplus.vercel.app` |

> Nota: `MERCADO_PAGO_ACCESS_TOKEN` en checklist anterior era nombre incorrecto. El código usa `MP_ACCESS_TOKEN`.

---

## 4. Build en Vercel

| Indicador | Estado |
|-----------|--------|
| Compilación TypeScript | ✅ Exitosa (25.4s) |
| Páginas generadas | ✅ 33 páginas |
| Warnings de Gemini API en build | ✅ Resueltos en segundo deploy (env vars activas) |
| Errores de build | ✅ Ninguno |
| Cache utilizado | ✅ Sí (segundo deploy más rápido) |

---

## 5. Validación post-deploy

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

---

## 6. QA manual pendiente

El usuario debe validar en navegador incógnito:

| ID | Acción | Esperado |
|----|--------|---------|
| P1 | Abrir `https://profeaplus.vercel.app` | Redirige a /app |
| P2 | `/app` sin sesión | Dashboard demo visible, banner sin datos |
| P3 | Menú lateral | Módulos A→K visibles |
| P4 | Acción protegida sin sesión | Modal de auth |
| P5 | `/conoce-profea` | Landing visible |
| P6 | `/login` | Formulario de login |
| P7 | DevTools Console | Sin errores críticos de Supabase/runtime |
| A1 | Login con cuenta real | Redirige a /app con datos |
| A2 | Crear curso de prueba | Funciona |
| A3 | Banco / Recursos / Reforzamiento / Revisión / Documentos | Sin errores |
| A4 | Logout | Funciona |

---

## 7. Pendientes

| Ítem | Estado | Prioridad |
|------|--------|-----------|
| Conectar GitHub a Vercel para auto-deploy | PENDING — GitHub connection falló durante setup (acceso privado/permisos) | Media |
| Agregar `NEXT_PUBLIC_APP_URL` si se usa en cliente | PENDING — verificar uso | Baja |
| Mercado Pago: configurar webhook URL en panel MP | PENDING — URL: `https://profeaplus.vercel.app/api/payments/webhook` | Alta (para pagos reales) |
| Mercado Pago: configurar back_url real | ✅ Resuelto — `APP_URL` apunta a dominio Vercel |
| Dominio personalizado (si aplica) | PENDING — configurar en Vercel Settings |
| Supabase Auth: agregar URL de producción como Redirect URL | PENDING — agregar `https://profeaplus.vercel.app/**` en Supabase Auth settings |

---

## 8. Seguridad

| Verificación | Estado |
|---|---|
| `.env.local` trackeado en git | ✗ NO — correcto |
| Backups `.sql` en git | ✗ NO — ignorados via `.gitignore` |
| Secrets hardcodeados en `src/` | ✗ Ninguno |
| Variables en Vercel | ✅ Todas encriptadas |

---

## 9. Veredicto

**Deploy controlado completado. PROFEA queda disponible en `https://profeaplus.vercel.app` para QA piloto.**

Próximos pasos críticos antes de uso real:
1. Abrir Supabase Dashboard → Auth → URL Configuration → agregar `https://profeaplus.vercel.app/**` como Redirect URL
2. Validar login real con cuenta de prueba
3. Configurar webhook de Mercado Pago si se usará billing
