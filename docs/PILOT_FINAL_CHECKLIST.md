# PROFEA — Checklist final para piloto

**Versión:** v0.1.0-pilot  
**Fecha:** 2026-05-06  
**Instrucciones:** Completar antes de invitar a los primeros docentes piloto.

---

## 1. Repositorio

- [x] Working tree limpio (`git status` → nothing to commit)
- [x] Último commit revisado (`b815b38` — feat: add stable docx export...)
- [x] `.env.local` no trackeado (`git ls-files .env.local` → vacío)
- [x] `supabase/.temp/` no trackeado
- [x] Sin secretos hardcodeados en `src/`
- [ ] Push a GitHub autorizado y ejecutado
- [ ] GitHub auto-deploy conectado en Vercel (o deploy manual ejecutado)

---

## 2. Supabase

- [x] Migraciones H/I/J/K aplicadas remotamente (2026-05-03)
- [x] RLS verificado en tablas principales (owner-only)
- [ ] Auth Site URL configurada: `https://profeaplus.vercel.app`
- [ ] Redirect URLs configuradas:
  - [ ] `https://profeaplus.vercel.app/auth/callback`
  - [ ] `https://profeaplus.vercel.app/reset-password`
  - [ ] `https://profeaplus.vercel.app/**`
- [ ] Reset password probado en producción (correo + link de reset)
- [ ] Primer signup real probado en producción

---

## 3. Vercel

- [x] Variables Production configuradas (7 variables — ver `docs/DEPLOY_CHECKLIST.md`)
- [x] `DATABASE_URL` usa Transaction Pooler (host `*.pooler.supabase.com`, puerto `6543`)
- [x] Deploy exitoso (commit `3a6e99a` — base estable)
- [ ] Nuevo deploy ejecutado con commits `6fa28ed` → `b815b38` (piloto features)
- [ ] Logs de build sin errores críticos post-deploy
- [ ] Logs de runtime monitoreados 30 min post-deploy

---

## 4. App — verificación en producción

### Auth y acceso
- [ ] `/login` — funciona
- [ ] `/signup` — crea cuenta real
- [ ] Reset password — correo llega + link funciona
- [ ] `/app` — dashboard visible post-login

### Demo y onboarding
- [ ] `/app/demo-piloto` — accesible sin login
- [ ] Datos ficticios visibles (no datos reales)
- [ ] Flujo A→K en demo funcional

### Módulos principales
- [ ] Cursos — crear curso
- [ ] Alumnos — agregar alumno
- [ ] Evaluaciones — crear evaluación con roster
- [ ] Informes — generar informe IA (o fallback simple)
- [ ] DOCX — descargar informe como DOCX
- [ ] Revisión pedagógica — ejecutar quality check
- [ ] Documentos institucionales — generar + descargar DOCX
- [ ] Diagnóstico — `/app/diagnostico` muestra checks verdes

### IA y errores
- [ ] Al superar límite: mensaje claro en español (no error 500)
- [ ] Sin generación automática al entrar a módulos

---

## 5. IA y costos

- [x] `GEMINI_API_KEY` configurada en Vercel Production
- [x] Límites de uso centralizados en `src/lib/usage.ts`
- [x] Mensaje de error 429 mapeado a mensaje en español
- [x] No hay generación automática al cargar páginas
- [ ] Verificar que `consumeUsageOrThrow()` funciona correctamente en prod con un test real

---

## 6. Seguridad

- [x] `.env.local` no trackeado en Git
- [x] Sin claves hardcodeadas en `src/`
- [x] RLS owner-only en todas las tablas principales
- [x] Logs de error usan solo `{ name, message }` — sin datos de estudiantes
- [x] `SUPABASE_SERVICE_ROLE_KEY` solo en server actions
- [x] `GEMINI_API_KEY` solo en server actions y nodos de grafo
- [ ] Confirmar que segunda cuenta no puede ver datos de primera cuenta (test RLS manual)

---

## 7. Piloto docente

- [ ] Docente(s) piloto identificados e invitados
- [ ] Canal de soporte definido (email, WhatsApp, o similar)
- [ ] Guion de demo preparado (ver `docs/PILOT_PRESENTATION_SUMMARY.md`)
- [ ] Formulario de feedback preparado (Google Form, Typeform, o similar)
- [ ] Fecha de revisión de feedback acordada (recomendado: 1 semana post-piloto)
- [ ] Aviso claro que es versión piloto y puede tener errores
- [ ] Docente sabe que los documentos son borradores y deben revisarse

---

## 8. Monitoreo post-lanzamiento

- [ ] Vercel logs monitoreados (Vercel → Deployment → Functions → Logs)
- [ ] Supabase usage monitoreado (Supabase Dashboard → Reports)
- [ ] Gemini API usage monitoreado (Google AI Studio → Usage)
- [ ] Mercado Pago (si activo): webhook funcional
- [ ] Plan de respuesta si IA falla (fallback simple ya está implementado)
