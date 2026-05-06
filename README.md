# PROFEA — Asistente IA para Docentes Chilenos

Plataforma SaaS EdTech para profesores. Genera informes pedagógicos, evaluaciones asistidas, banco de preguntas, reforzamiento automático, documentos institucionales y más, usando Gemini IA y LangGraph.

**Stack:** Next.js 14 · Supabase · LangGraph · Gemini 2.5 Flash · Mercado Pago · Vercel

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
| [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md) | Variables de entorno, Supabase Auth URLs, DATABASE_URL, diagnóstico |
| [docs/DEPLOY_ENV_CHECKLIST.md](docs/DEPLOY_ENV_CHECKLIST.md) | Checklist de deploy local y producción |
| [docs/CURRENT_PROJECT_STATUS.md](docs/CURRENT_PROJECT_STATUS.md) | Estado actual del proyecto, fases A→K |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | Runbook de operaciones |
| [docs/COST_GUARDRAILS.md](docs/COST_GUARDRAILS.md) | Reglas de costo IA |
