# PROFEA — Deploy Environment Checklist

**Usar antes de cada deploy a producción.**

---

## Local — Desarrollo

- [ ] `.env.local` existe en la raíz del proyecto
- [ ] `.env.local` NO está trackeado en git (`git ls-files .env.local` devuelve vacío)
- [ ] `NEXT_PUBLIC_SUPABASE_URL` configurado con URL real de Supabase
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` configurado con anon key real
- [ ] `SUPABASE_SERVICE_ROLE_KEY` configurado con service_role key real
- [ ] `GEMINI_API_KEY` configurado y válido
- [ ] `DATABASE_URL` configurado (directo para local, Pooler para producción)
- [ ] `MP_ACCESS_TOKEN` configurado si se usa billing (TEST en desarrollo)
- [ ] `MP_WEBHOOK_SECRET � server-only � Production + Preview � requerido para go-live real
- [ ] `APP_URL=http://localhost:3000` configurado
- [ ] `npm run lint` — sin errores
- [ ] `npx tsc --noEmit` — sin errores de tipos
- [ ] `npm run build` — compilación exitosa
- [ ] `npm run dev` — servidor levanta sin errores críticos

---

## Supabase Auth — URL Configuration

Configurar en: Supabase Dashboard → Authentication → URL Configuration

### Local
- [ ] Site URL: `http://localhost:3000`
- [ ] Redirect URLs incluye: `http://localhost:3000/auth/callback`
- [ ] Redirect URLs incluye: `http://localhost:3000/reset-password`

### Producción
- [ ] Site URL: `https://profeaplus.vercel.app` (o dominio propio)
- [ ] Redirect URLs incluye: `https://profeaplus.vercel.app/auth/callback`
- [ ] Redirect URLs incluye: `https://profeaplus.vercel.app/reset-password`
- [ ] Redirect URLs incluye: `https://profeaplus.vercel.app/**`

---

## Vercel — Environment Variables

Configurar en: Vercel → Project → Settings → Environment Variables

- [ ] `NEXT_PUBLIC_SUPABASE_URL` — Production + Preview
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Production + Preview
- [ ] `SUPABASE_SERVICE_ROLE_KEY` — Production + Preview
- [ ] `DATABASE_URL` — Production + Preview — **usar Transaction Pooler**
- [ ] `GEMINI_API_KEY` — Production + Preview
- [ ] `MP_ACCESS_TOKEN` — Production + Preview (credenciales PRODUCCIÓN, no TEST)
- [ ] `MP_WEBHOOK_SECRET � server-only � Production + Preview � requerido para go-live real
- [ ] `APP_URL` — Production + Preview (`https://profeaplus.vercel.app` en Prod; URL de preview en Preview)

### Verificar formato de DATABASE_URL para Vercel
- [ ] Host es `*.pooler.supabase.com` (NO `db.*.supabase.co`)
- [ ] Puerto es `6543` (NO `5432`)
- [ ] Usuario es `postgres.TU_PROJECT_REF` (con punto)
- [ ] Query string incluye `?pgbouncer=true` (recomendado para consistencia, aunque el driver nativo `pg` lo ignora)
- [ ] Contraseña URL-encoded si tiene caracteres especiales (`@` → `%40`, `#` → `%23`)
- [ ] Sin comillas. Sin espacios. Sin saltos de línea.
- [ ] Monitorear logs Vercel por `[AI_CHECKPOINTER_FALLBACK]` — indica que LangGraph cayó a MemorySaver
- [ ] Redeploy ejecutado después de cambiar variables

---

## Migraciones

- [ ] Todas las migraciones de `supabase/migrations/` aplicadas en producción
- [ ] Verificar con: Supabase → Database → Migrations

---

## Prueba funcional post-deploy

- [ ] Login con cuenta real funciona
- [ ] Forgot password envía correo de recuperación
- [ ] Link de reset password lleva a `/reset-password` (no a `/app`)
- [ ] Reset password permite cambiar contraseña exitosamente
- [ ] Crear curso funciona
- [ ] Agregar alumno funciona
- [ ] Generar informe IA funciona (sin error 404 de modelo)
- [ ] Banco de preguntas IA funciona
- [ ] Recursos IA funciona
- [ ] Reforzamiento IA funciona
- [ ] Quality Checker IA funciona
- [ ] Documentos institucionales IA funciona
- [ ] Evaluación asistida IA funciona
- [ ] Resumen semanal IA funciona (opcional)
- [ ] Billing / checkout Mercado Pago funciona (si activado)
- [ ] Verificar que `MP_ACCESS_TOKEN` en Vercel es LIVE (no TEST) antes de go-live real
- [ ] Verificar que `APP_URL` en Vercel apunta a URL de producción real
- [ ] Monitorear logs Vercel por `[MP_CHECKOUT]` para errores de back_url
- [ ] Configurar webhook MP: `https://profeaplus.vercel.app/api/payments/webhook` en panel MP
- [ ] Configurar `MP_WEBHOOK_SECRET � server-only � Production + Preview � requerido para go-live real

---

## Seguridad post-deploy

- [ ] `.env.local` no aparece en `git ls-files .env.local`
- [ ] `supabase/.temp/` no aparece en `git ls-files supabase/.temp/`
- [ ] `git grep -n "postgresql://.*@" -- src/` devuelve vacío
- [ ] No hay claves hardcodeadas en `src/`
- [ ] Logs de Vercel no muestran valores de variables de entorno
