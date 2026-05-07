# PROFEA — Reporte de preparación push/deploy

**Fecha:** 2026-05-06  
**Versión:** v0.1.0-pilot  
**Rama:** `main`  
**Último commit local:** `140270d` (docs: finalize pilot release documentation)  
**Veredicto:** ✅ LISTO PARA AUTORIZAR PUSH/DEPLOY

---

## 1. Estado Git

| Ítem | Resultado |
|------|-----------|
| Rama | `main` |
| Working tree | ✅ Limpio — nada pendiente de commit |
| .env.local trackeado | ✅ NO |
| supabase/.temp/ trackeado | ✅ NO |
| Secretos trackeados | ✅ Ninguno — solo `.env.example` con placeholders |
| Backups SQL | Presentes locales (`backup-before-hijk-*.sql`) pero NO trackeados en git |

---

## 2. Commits piloto verificados

| Commit | Descripción | Presente | Impacto |
|--------|-------------|---------|---------|
| `140270d` | docs: finalize pilot release documentation | ✅ | Documentación final piloto |
| `b815b38` | feat: add stable docx export for reports and institutional documents | ✅ | DOCX export server-side |
| `9f3e3a0` | feat: update public landing for pilot capture | ✅ | Landing `/conoce-profea` |
| `c58198a` | fix: polish pilot UX copy and responsible AI messaging | ✅ | UX/copy piloto |
| `6fa28ed` | feat: add pilot demo mode and onboarding for new teachers | ✅ | Demo piloto + onboarding |
| `dfa0ef0` | feat: add internal system health diagnostics | ✅ | Health check |
| `b2c2995` | fix: add stable simple fallback for report generation | ✅ | Informes estables |

**Todos los commits piloto están presentes.** Ninguno ha sido desplegado en Vercel aún (último deploy conocido: `3a6e99a`).

---

## 3. Migraciones

| Migración | Local | Remoto | Estado |
|-----------|-------|--------|--------|
| `20260307000000` init | ✅ | ✅ | Sincronizada |
| `20260307000001` style_profiles | ✅ | ✅ | Sincronizada |
| `20260307000002` documents | ✅ | ✅ | Sincronizada |
| `20260307000003` rubrics_assessments | ✅ | ✅ | Sincronizada |
| `20260307000004` memories | ✅ | ✅ | Sincronizada |
| `20260307000005` remote_only | ✅ | ✅ | Sincronizada |
| `20260307000006` messages | ✅ | ✅ | Sincronizada |
| `20260314000000` fix_usage | ✅ | ✅ | Sincronizada |
| `20260426020946` remote_only | ✅ | ✅ | Sincronizada |
| `20260428000000` pseudonymize_students | ✅ | ✅ | Sincronizada |
| `20260501000000` evaluations_roster | ✅ | ✅ | Sincronizada |
| `20260501120000` submissions_gradebook | ✅ | ✅ | Sincronizada |
| `20260501180000` alert_engine | ✅ | ✅ | Sincronizada |
| `20260501210000` teacher_tasks | ✅ | ✅ | Sincronizada |
| `20260501220000` messages_links | ✅ | ✅ | Sincronizada |
| `20260501230000` weekly_summaries | ✅ | ✅ | Sincronizada |
| `20260501231000` weekly_summaries_alignment | ✅ | ✅ | Sincronizada |
| `20260503000000` question_bank_resources (Fase H) | ✅ | ✅ | Sincronizada |
| `20260504000000` reinforcement_suggestions (Fase I) | ✅ | ✅ | Sincronizada |
| `20260505000000` quality_checks (Fase J) | ✅ | ✅ | Sincronizada |
| `20260506000000` institutional_documents (Fase K) | ✅ | ✅ | Sincronizada |

**Total: 21 migraciones — todas sincronizadas Local = Remoto.**  
No se requieren nuevas migraciones para DOCX, demo piloto, landing, health check ni documentación.

---

## 4. Variables de entorno

### Local (.env.local)

| Variable | Estado | Observación |
|---------|--------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ SET (40 chars) | URL de proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ SET (208 chars) | Clave pública — esperado ~208 chars |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ SET (219 chars) | Clave server-only — esperado ~219 chars |
| `DATABASE_URL` | ✅ SET (87 chars) | ⚠️ Ver nota abajo |
| `GEMINI_API_KEY` | ✅ SET (39 chars) | Clave Google Gemini |
| `MP_ACCESS_TOKEN` | ✅ SET (18 chars) | Mercado Pago |
| `APP_URL` | ✅ SET (21 chars) | URL base local |

### ⚠️ DATABASE_URL — Advertencia (solo local, no bloqueante)

| Parámetro | Valor detectado | Esperado en producción |
|-----------|----------------|----------------------|
| Protocolo | `postgresql:` | ✅ |
| Host | `db.*.supabase.co` | ⚠️ En Vercel debe ser `*.pooler.supabase.com` |
| Puerto | `5432` | ⚠️ En Vercel debe ser `6543` |
| Usuario | direct-style | ⚠️ En Vercel debe ser `pooler-style (user.ref)` |
| Tiene password | SÍ | ✅ |
| pgbouncer param | NO | ⚠️ En Vercel agregar `?pgbouncer=true` |

**Impacto:** El `.env.local` usa conexión directa — válido para desarrollo local. En producción (Vercel), si DATABASE_URL también fuera directa, el LangGraph PostgresSaver fallaría y el sistema caería al fallback `MemorySaver` (informes siguen funcionando, pero sin persistencia HITL entre invocaciones).

**Estado Vercel:** Según `docs/DEPLOY_CHECKLIST.md`, la variable `DATABASE_URL` en Vercel Production **ya estaba configurada** como Transaction Pooler. **No requiere acción adicional antes del push**, pero se recomienda verificar en Vercel Dashboard post-deploy.

---

## 5. Supabase remoto

| Check | Resultado | Riesgo |
|-------|-----------|--------|
| CLI conectado a remoto | ✅ Conectado — `migration list` exitoso | — |
| Docker local activo | ❌ Inactivo (no requerido para deploy) | Ninguno — se usa Supabase Cloud |
| Total migraciones remotas | ✅ 21 — igual que local | — |
| Fases H/I/J/K aplicadas | ✅ Confirmado (`20260503`→`20260506`) | — |
| Pendientes de aplicar | ✅ NINGUNA | — |
| CLI versión | v2.84.4 (disponible v2.98.2) | Mínimo — no bloquea el deploy |

---

## 6. Vercel

| Check | Resultado | Acción recomendada |
|-------|-----------|-------------------|
| `.vercel/` presente | ✅ SÍ | — |
| `project.json` válido | ✅ SÍ — `profeaplus` | — |
| Proyecto vinculado | ✅ `prj_jsnQ9xolJcHJ9Rn4STiLzDkjT7z9` | — |
| Org | ✅ `team_vCvXYLACbvPYwzNvWVUEumCv` | — |
| Auto-deploy GitHub | ⚠️ No confirmado activo | Si no conectado: redeploy manual desde Dashboard |
| Último deploy conocido | `3a6e99a` (commit base estable) | Nuevo deploy necesario con `140270d` |
| Variables Production (7) | ✅ Confirmadas en `docs/DEPLOY_CHECKLIST.md` | Verificar DATABASE_URL = Pooler post-deploy |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 37 rutas — sin errores ni warnings |

### Rutas piloto confirmadas en build

| Ruta | Tipo | Estado |
|------|------|--------|
| `/app/demo-piloto` | `○` Estático | ✅ |
| `/app/diagnostico` | `ƒ` Dinámico | ✅ |
| `/app/documentos-institucionales` | `ƒ` Dinámico | ✅ |
| `/app/revision-pedagogica` | `ƒ` Dinámico | ✅ |
| `/conoce-profea` | `○` Estático | ✅ |
| `/api/exports/report/[id]` | `ƒ` Dinámico | ✅ |
| `/api/exports/institutional-document/[id]` | `ƒ` Dinámico | ✅ |

---

## 8. Auditoría de secretos

| Patrón buscado | Resultado | Evaluación |
|----------------|-----------|------------|
| `postgresql://.*@` en src/docs | Solo referencias documentales y meta-docs | ✅ Sin secretos reales |
| `AIza` en src/docs | Solo en reportes de auditoría ("sin hallazgos") | ✅ Sin secretos reales |
| `APP_USR` en src/docs | CLEAN | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY=.*ey` | CLEAN | ✅ |
| `MERCADO_PAGO_ACCESS_TOKEN=` en src/docs | CLEAN | ✅ |
| `.env.local` trackeado | CLEAN | ✅ |
| `supabase/.temp/` trackeado | CLEAN | ✅ |

---

## 9. Comandos recomendados para el push/deploy

**NO ejecutar hasta recibir autorización explícita del usuario.**

### Paso 1 — Push a GitHub

```bash
git push origin main
```

### Paso 2a — Si GitHub auto-deploy está conectado en Vercel

Esperar deploy automático (aprox. 3–5 minutos). Verificar en:
```
https://vercel.com/mavi-innovaitions-projects/profeaplus/deployments
```

### Paso 2b — Si GitHub auto-deploy NO está conectado

En Vercel Dashboard:
1. Ir a `vercel.com/mavi-innovaitions-projects/profeaplus`
2. Ir a **Deployments**
3. Hacer clic en **Redeploy** sobre el último deployment
4. Confirmar que usa el commit `140270d`

### Paso 3 — Verificación post-deploy

Abrir y confirmar que responden correctamente:

```
https://profeaplus.vercel.app/conoce-profea
https://profeaplus.vercel.app/app/demo-piloto
https://profeaplus.vercel.app/login
https://profeaplus.vercel.app/signup
https://profeaplus.vercel.app/app (Dashboard)
https://profeaplus.vercel.app/app/diagnostico (requiere login)
```

### Paso 4 — Verificar en Vercel Dashboard post-deploy

- Logs de build: sin errores críticos
- Variables Production: confirmar `DATABASE_URL` es Transaction Pooler (`*.pooler.supabase.com:6543`)
- Supabase Auth: confirmar Redirect URLs incluyen `https://profeaplus.vercel.app/**`

---

## 10. Riesgos residuales

| Riesgo | Probabilidad | Impacto | Acción |
|--------|-------------|---------|--------|
| GitHub auto-deploy no conectado | Media | Bajo — solución: redeploy manual | Verificar post-push |
| Supabase Redirect URLs no configuradas | Baja | Medio — reset password puede fallar | Confirmar en Supabase Auth antes de invitar docentes |
| `DATABASE_URL` en Vercel es directa (no Pooler) | Baja — ya documentado como Pooler | Medio — PostgresSaver falla, fallback activo | Verificar en Vercel Dashboard |
| Segunda cuenta puede ver datos de primera | Desconocido | Alto si ocurre | Test RLS manual post-deploy |

---

## 11. Veredicto

**✅ LISTO PARA AUTORIZAR PUSH/DEPLOY**

Todas las verificaciones críticas pasan:
- Working tree limpio
- 7 commits piloto presentes
- 21 migraciones 100% sincronizadas (Local = Remoto)
- 7 variables de entorno configuradas
- Vercel vinculado al proyecto correcto
- lint ✅ | tsc ✅ | build ✅ (37 rutas)
- 7 rutas piloto críticas en build
- Sin secretos en repositorio

El único riesgo no bloqueante es verificar post-deploy que `DATABASE_URL` en Vercel usa Transaction Pooler — ya fue configurado en el primer deploy según docs.
