# PROFEA — Asistente IA para Docentes Chilenos

Plataforma SaaS EdTech para profesores. Genera informes pedagógicos, evaluaciones asistidas, banco de preguntas, reforzamiento automático, documentos institucionales y más, usando Gemini IA y LangGraph.

**Stack:** Next.js 16 · Supabase · LangGraph · Gemini 2.5 Flash · Mercado Pago · Vercel

---

## Quick Start Local

```bash
# 1. Clonar e instalar dependencias
git clone https://github.com/Mavi1-Jo/PROFEAPLUS.git
cd PROFEAPLUS
npm install

# 2. Configurar variables de entorno
cp .env.example .env.local
# Editar .env.local con los valores reales (ver docs/ENVIRONMENT_SETUP.md)

# 3. Verificar
npm run lint
npm run build

# 4. Levantar
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000)

---

## Configuración de entorno

Ver la guía completa: [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md)

Variables requeridas:

| Variable | Dónde obtenerla |
|----------|----------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API |
| `DATABASE_URL` | Supabase → Project Settings → Database → Connection pooling |
| `GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com/) |
| `MP_ACCESS_TOKEN` | Mercado Pago Developers Panel |
| `APP_URL` | `http://localhost:3000` en local |

---

## Deploy

Checklist de deploy: [docs/DEPLOY_ENV_CHECKLIST.md](docs/DEPLOY_ENV_CHECKLIST.md)

Deploy en producción: [profeaplus.vercel.app](https://profeaplus.vercel.app)

---

## Comandos principales

```bash
npm run dev       # Servidor de desarrollo (localhost:3000)
npm run build     # Build de producción
npm run lint      # Lint con ESLint
npx tsc --noEmit  # Verificación de tipos TypeScript
```

---
 
## Documentación técnica

| Documento | Descripción |
|-----------|-------------|
| [docs/CURRENT_PROJECT_STATUS.md](docs/CURRENT_PROJECT_STATUS.md) | Estado actual — módulos, rutas, seguridad, riesgos |
| [docs/RELEASE_NOTES_v0.1.0_PILOT.md](docs/RELEASE_NOTES_v0.1.0_PILOT.md) | Release notes v0.1.0-pilot |
| [docs/PILOT_FINAL_CHECKLIST.md](docs/PILOT_FINAL_CHECKLIST.md) | Checklist accionable antes del piloto |
| [docs/TECHNICAL_HANDOFF_PILOT.md](docs/TECHNICAL_HANDOFF_PILOT.md) | Handoff técnico — stack, comandos, estructura |
| [docs/PILOT_PRESENTATION_SUMMARY.md](docs/PILOT_PRESENTATION_SUMMARY.md) | Resumen comercial/pedagógico para presentar |
| [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md) | Variables de entorno y configuración |
| [docs/DEPLOY_ENV_CHECKLIST.md](docs/DEPLOY_ENV_CHECKLIST.md) | Checklist de deploy local y producción |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | Runbook de operaciones |
| [docs/COST_GUARDRAILS.md](docs/COST_GUARDRAILS.md) | Reglas de costo IA |
| [docs/PILOT_DEMO_SCRIPT.md](docs/PILOT_DEMO_SCRIPT.md) | Guion de demo piloto 5–7 minutos |
| [docs/PILOT_FEEDBACK_FORM.md](docs/PILOT_FEEDBACK_FORM.md) | Formulario de feedback docente (Google Forms-ready) |
| [docs/PILOT_OBSERVATION_CHECKLIST.md](docs/PILOT_OBSERVATION_CHECKLIST.md) | Checklist de observación para demos |
| [docs/PILOT_EXECUTION_PLAN.md](docs/PILOT_EXECUTION_PLAN.md) | Plan de ejecución del piloto controlado |
| [docs/PILOT_PRIORITIZATION_BOARD.md](docs/PILOT_PRIORITIZATION_BOARD.md) | Tablero de priorización post-piloto |
| [docs/BACKLOG_v0.2.0_TEMPLATE.md](docs/BACKLOG_v0.2.0_TEMPLATE.md) | Backlog template v0.2.0 |
| [docs/PILOT_RESULTS_REPORT_TEMPLATE.md](docs/PILOT_RESULTS_REPORT_TEMPLATE.md) | Plantilla de reporte de resultados piloto |
| [docs/PILOT_FEEDBACK_ANALYSIS_GUIDE.md](docs/PILOT_FEEDBACK_ANALYSIS_GUIDE.md) | Guía de análisis de feedback docente |
