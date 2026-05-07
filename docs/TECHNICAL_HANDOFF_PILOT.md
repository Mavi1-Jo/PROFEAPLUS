# PROFEA — Handoff técnico piloto

**Versión:** v0.1.0-pilot  
**Fecha:** 2026-05-06  
**Para:** Dev que retoma el proyecto o revisa el estado técnico

---

## Stack técnico

| Capa | Tecnología | Versión |
|------|-----------|---------|
| Framework | Next.js (App Router) | 16.1.6 |
| UI | React | 19.2.3 |
| Estilos | Tailwind CSS v4 | ^4 |
| Base de datos | Supabase (PostgreSQL) | @supabase/ssr ^0.9.0 |
| Auth | Supabase Auth | — |
| IA generativa | Google Gemini via `@google/genai` | ^1.44.0 |
| Orquestación IA | LangGraph / LangChain | @langchain/langgraph ^1.2.8 |
| Checkpointer IA | PostgresSaver (Supabase) con fallback MemorySaver | — |
| Exportación DOCX | docx | ^9.6.1 |
| Pagos | Mercado Pago | ^2.12.0 |
| Deploy | Vercel | — |
| Componentes UI | shadcn/ui + lucide-react | — |

---

## Comandos principales

```bash
npm run dev          # Servidor de desarrollo (localhost:3000)
npm run build        # Build de producción
npm run lint         # ESLint
npx tsc --noEmit     # Verificación de tipos TypeScript
```

---

## Estructura de carpetas relevantes

```
src/
├── app/
│   ├── actions/         # 22 server actions (CRUD, IA, auth, system)
│   ├── api/
│   │   ├── exports/     # Route handlers de descarga DOCX
│   │   └── payments/    # Mercado Pago checkout/webhook/cancel
│   ├── app/             # Páginas autenticadas (/app/*)
│   └── [auth pages]/    # login, signup, forgot-password, reset-password...
├── components/
│   ├── export/          # DownloadDocxButton
│   ├── demo/            # Componentes del demo piloto
│   ├── reports/         # ReportWizard
│   ├── institutional-documents/
│   └── ui/              # shadcn/ui components
├── lib/
│   ├── ai/              # Modelos Gemini, grafos LangGraph (report, grading)
│   ├── copy/            # PROFEA_COPY (microcopy central)
│   ├── demo/            # Datos ficticios del demo piloto
│   ├── export/          # generateDocxBuffer, sanitizeFilename
│   ├── supabase/        # client.ts, server.ts, service.ts, middleware.ts
│   └── usage.ts         # Límites IA: consumeUsageOrThrow, recordUsageEvent
supabase/
└── migrations/          # 20 migraciones SQL aplicadas
docs/                    # Documentación del proyecto
```

---

## Variables de entorno requeridas

| Variable | Uso | Exposición |
|---------|-----|------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase client (browser) | Pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase client (browser) | Pública |
| `SUPABASE_SERVICE_ROLE_KEY` | Operaciones admin server-side | Server-only |
| `DATABASE_URL` | LangGraph PostgresSaver checkpointer | Server-only |
| `GEMINI_API_KEY` | Todos los módulos IA | Server-only |
| `MP_ACCESS_TOKEN` | Mercado Pago checkout/webhook | Server-only |
| `APP_URL` | Callback URL de pagos | Server-only |

Ver guía completa: `docs/ENVIRONMENT_SETUP.md`

**DATABASE_URL para producción:** debe usar Transaction Pooler de Supabase (host `*.pooler.supabase.com`, puerto `6543`).

---

## Server actions principales

| Archivo | Qué hace |
|---------|---------|
| `actions/auth.ts` | Login, signup, logout, reset password |
| `actions/courses.ts` | CRUD cursos |
| `actions/students.ts` | CRUD alumnos |
| `actions/evaluations.ts` | Evaluaciones + roster automático |
| `actions/gradebook.ts` | Notas + submissions |
| `actions/alerts.ts` | Motor de alertas + acciones |
| `actions/tasks.ts` | Pendientes docentes |
| `actions/messages.ts` | Comunicaciones IA |
| `actions/report.ts` | Informes IA (LangGraph + fallback simple) |
| `actions/grading.ts` | Evaluación asistida IA |
| `actions/reinforcement.ts` | Reforzamiento IA |
| `actions/quality-checks.ts` | Quality checker pedagógico |
| `actions/institutional-documents.ts` | Documentos institucionales IA |
| `actions/question-bank.ts` | Banco de preguntas IA |
| `actions/resources.ts` | Recursos pedagógicos IA |
| `actions/weekly-summary.ts` | Resumen semanal IA |
| `actions/style.ts` | Perfil de estilo docente IA |
| `actions/documents.ts` | CRUD tabla `documents` (informes guardados) |
| `actions/system-health.ts` | Health check interno |
| `actions/memory.ts` | Memoria pedagógica por alumno |

---

## Migraciones de base de datos

Las migraciones están en `supabase/migrations/`. Las 20 migraciones aplicadas cubren:
- Auth, perfiles, cursos, alumnos, planes, RLS base
- Documentos, rúbricas, evaluaciones, mensajes
- Evaluaciones grupales + roster (Fase B)
- Submissions + gradebook (Fase C)
- Motor de alertas (Fase D)
- Pendientes docentes (Fase E)
- Links alertas↔tareas↔mensajes (Fase F)
- Resumen semanal (Fase G)
- Banco de preguntas + recursos (Fase H)
- Reforzamiento (Fase I)
- Quality checker (Fase J)
- Documentos institucionales (Fase K)

**Para aplicar en nuevo entorno:** `supabase db push` (con CLI configurado y proyecto remoto conectado).

---

## Cómo correr local

```bash
# 1. Clonar
git clone https://github.com/Mavi1-Jo/PROFEAPLUS.git
cd PROFEAPLUS

# 2. Instalar dependencias
npm install

# 3. Configurar variables
cp .env.example .env.local
# Editar .env.local con valores reales (ver docs/ENVIRONMENT_SETUP.md)

# 4. Levantar
npm run dev
# → http://localhost:3000
```

---

## Cómo validar antes de deploy

```bash
npm run lint       # Sin errores
npx tsc --noEmit   # Sin errores de tipos
npm run build      # Build exitoso — debe mostrar 37 rutas aprox.
```

---

## Cómo revisar el health check

1. Iniciar sesión en `https://profeaplus.vercel.app` (o localhost:3000).
2. Ir a `/app/diagnostico`.
3. Verificar que los 10 checks estén en verde o con advertencias controladas.
4. Si `DATABASE_URL` falla: informes usan `MemorySaver` (funcional, sin HITL persistente).

---

## Cómo hacer un deploy controlado

```bash
# 1. Verificar estado local
git status        # Working tree limpio
git log --oneline -5   # Último commit revisado

# 2. Validar
npm run lint && npx tsc --noEmit && npm run build

# 3. Push a GitHub (si el auto-deploy está conectado)
git push origin main

# 4. Si no hay auto-deploy: deploy manual desde Vercel Dashboard
# Vercel → Project → Deployments → Redeploy
```

---

## Qué NO tocar sin autorización

| Área | Razón |
|------|-------|
| `.env.local` | Secretos reales — nunca commitear |
| `supabase/migrations/` | Cambiar migraciones puede romper la DB remota |
| `src/lib/supabase/service.ts` | Usa service_role — solo para operaciones admin |
| `src/lib/usage.ts` | Cambiar límites afecta billing y costos IA |
| `src/app/api/payments/` | Afecta flujo de pagos de Mercado Pago |
| Variables en Vercel | Afectan producción directamente |
| `src/lib/ai/graph/` | Grafos LangGraph — cambios pueden romper informes |

---

## Reportes de fase (historial técnico)

| Reporte | Cubre |
|---------|-------|
| `docs/PHASE_H_QUESTION_BANK_RESOURCES_REPORT.md` | Banco de preguntas y recursos (Fase H) |
| `docs/PHASE_I_REINFORCEMENT_REPORT.md` | Reforzamiento (Fase I) |
| `docs/PHASE_J_QUALITY_CHECKER_REPORT.md` | Quality checker (Fase J) |
| `docs/PHASE_K_INSTITUTIONAL_DOCUMENTS_REPORT.md` | Documentos institucionales (Fase K) |
| `docs/REPORTS_SIMPLE_FALLBACK_REPORT.md` | Informes: fallback simple estable |
| `docs/SYSTEM_HEALTH_CHECK_REPORT.md` | Health check interno |
| `docs/DEMO_MODE_ONBOARDING_REPORT.md` | Demo piloto y onboarding |
| `docs/UX_COPY_PILOT_POLISH_REPORT.md` | QA UX y microcopy piloto |
| `docs/LANDING_PILOT_CAPTURE_REPORT.md` | Landing `/conoce-profea` |
| `docs/DOCX_EXPORT_REPORT.md` | Exportación DOCX estable |
| `docs/USAGE_LIMITS_FIX_REPORT.md` | Límites IA centralizados |
| `docs/VERCEL_DEPLOY_REPORT.md` | Primer deploy a Vercel |

---

## Contacto de referencia

Proyecto: PROFEA (PROFEAPLUS)  
URL producción: `https://profeaplus.vercel.app`  
Email piloto: `contacto@profea.cl`  
Repositorio: `https://github.com/Mavi1-Jo/PROFEAPLUS`
