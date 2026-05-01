# RUNBOOK — Ejecución fase por fase (Cursor Autopilot) — v1

Este RUNBOOK define el orden de ejecución del proyecto y cómo debe actuar el agente (Cursor).
Está pensado para que cada fase sea pequeña, verificable y segura.

IMPORTANTE:
- El agente debe obedecer `CURSOR_RULES.md`.
- Cada fase termina con "gates" (lint/typecheck/build + verificación DB si aplica).
- No se pasa a la siguiente fase sin éxito total.

---

## 0) Cómo usar este RUNBOOK (para el humano)
En Cursor, siempre usar este prompt base:

"Lee `docs/RUNBOOK.md` y `CURSOR_RULES.md`.
Ejecuta SOLO la fase [FASE_ID] exactamente como está descrita aquí.
No hagas features fuera de la fase.
Al final corre los gates obligatorios.
Si falla algo, corrige y reintenta.
Actualiza `docs/CHANGELOG.md` con resultados y comandos ejecutados.
Detente y espera mi confirmación."

---

## 1) Gates obligatorios (después de cada fase)
Ejecutar:
- `pnpm lint`
- `pnpm typecheck`
- `pnpm build`

Si la fase incluye DB/migraciones:
- aplicar migraciones (según setup)
- validar que RLS está activo y que no existe acceso cruzado

Además:
- si se agregaron variables nuevas: actualizar `.env.example`

---

## 2) Estructura de fases
Las fases se dividen por MÓDULOS y SUBFASES.
Formato de ID:
- F1.1, F1.2...
- F2.1, F2.2...

Cada subfase incluye:
- Objetivo
- Qué debe implementar
- Archivos que puede tocar
- Checklist (resultado)
- Gates

---

# FASE 0 — Preparación de documentación y contratos (sin código productivo)
> Objetivo: preparar los archivos que controlan el proyecto.
> NOTA: como ya hicimos parte de esto en (A), esta fase suele ser rápida.

## F0.1 — Crear estructura de carpetas y docs base
Objetivo:
- Asegurar que existen todos los archivos de control.

Debe:
- Crear carpetas:
  - `/docs`
  - `/contracts`
  - `/prompts/v1`
- Crear archivos si faltan:
  - docs/PROJECT_MASTER.md (vacío por ahora)
  - docs/CHANGELOG.md
  - docs/DECISIONS.md
  - contracts/DB_SCHEMA.md (se completa en fase C)
  - contracts/API_SCHEMA.md (fase E)
  - contracts/PROMPTS_SCHEMA.md (fase D)
  - prompts/v1/.keep (o placeholder)
  - .env.example

Puede tocar:
- solo docs/, contracts/, prompts/, .env.example, README.md

Checklist:
- estructura creada
- no hay código aún o mínimo

Gates:
- N/A (si no hay app). Si ya existe app, correr gates.

---

# FASE 1 — Bootstrap del proyecto (Next.js + UI base)
> Objetivo: crear el proyecto web y una UI base consistente.

## F1.1 — Crear proyecto Next.js + TypeScript + Tailwind
Objetivo:
- Iniciar repo Next.js listo para desarrollo.

Debe:
- Crear Next.js App Router
- TypeScript habilitado
- Tailwind configurado
- pnpm como package manager
- scripts: dev, build, lint, typecheck

Puede tocar:
- package.json, tsconfig, tailwind config, app/*

Checklist:
- `pnpm dev` levanta
- home page carga

Gates:
- lint/typecheck/build

---

## F1.2 — Instalar y configurar shadcn/ui
Objetivo:
- Tener componentes UI profesionales y rápidos.

Debe:
- Instalar shadcn/ui
- Añadir componentes mínimos: Button, Input, Card, Dialog, Toast (sonner)
- Layout base en app

Puede tocar:
- components/ui/*
- app/layout.tsx
- styles globals

Checklist:
- botones/inputs se ven bien
- responsive básico

Gates:
- lint/typecheck/build

---

## F1.3 — Layout “App” con menú 4 secciones (skeleton)
Objetivo:
- Dejar estructura UX lista para módulos.

Debe:
- Ruta `/app` (dashboard)
- Sidebar o bottom nav (mobile friendly) con:
  - Informes
  - Evaluar
  - Comunicaciones
  - Cursos/Alumnos
- Cada sección puede ser placeholder (página vacía con título)

Puede tocar:
- app/app/* (o app/(app)/* según estructura)
- components/layout/*

Checklist:
- navegación funciona
- UI usable en móvil

Gates:
- lint/typecheck/build

---

# FASE 2 — Supabase Auth + Seguridad base
> Objetivo: login/registro y protección de rutas.

## F2.1 — Cliente Supabase y variables env
Objetivo:
- Conectar front con Supabase de forma segura.

Debe:
- Crear `/lib/supabase/client.ts` (anon key)
- Crear `/lib/supabase/server.ts` (para server components si aplica)
- Configurar `.env.example` con:
  - NEXT_PUBLIC_SUPABASE_URL
  - NEXT_PUBLIC_SUPABASE_ANON_KEY
- Documentar en README cómo configurar `.env.local`

Puede tocar:
- lib/*
- .env.example
- README.md

Checklist:
- no hay secretos hardcoded

Gates:
- lint/typecheck/build

---

## F2.2 — Pantallas Login y Signup
Objetivo:
- Usuarios se registran e ingresan.

Debe:
- Rutas:
  - `/login`
  - `/signup`
- Formularios con validación (Zod)
- Errores claros
- Redirección a `/app` post login
- Botón logout en UI

Puede tocar:
- app/login, app/signup
- components/auth/*

Checklist:
- signup crea usuario
- login funciona
- logout funciona

Gates:
- lint/typecheck/build

---

## F2.3 — Middleware para proteger `/app/**`
Objetivo:
- Nadie sin sesión entra.

Debe:
- middleware.ts que verifica sesión/cookies
- Redirige a /login si no autenticado

Checklist:
- /app redirige a /login si no hay sesión
- /login visible siempre

Gates:
- lint/typecheck/build

---

# FASE 3 — DB base + RLS + Billing (Stripe) + Usage (Paywall)
> Objetivo: suscripciones, plan y límites. (Se define con contratos en fase C/E)

## F3.1 — Integrar Stripe SDK + env + página Billing (UI)
Objetivo:
- Preparar UI de planes y endpoints.

Debe:
- `.env.example` Stripe keys placeholders:
  - NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  - STRIPE_SECRET_KEY
  - STRIPE_WEBHOOK_SECRET
  - STRIPE_PRICE_PRO_MONTHLY
  - STRIPE_PRICE_PREMIUM_MONTHLY
  - (opcional) yearly
- Página: `/app/billing`
  - muestra plan actual (placeholder si aún no DB)
  - botones Upgrade (placeholder)
  - botón “Administrar suscripción” (placeholder)

Gates:
- lint/typecheck/build

---

## F3.2 — Endpoints Stripe: checkout + portal + webhook (estructura)
Objetivo:
- Crear endpoints sin romper seguridad.

Debe:
- /api/stripe/checkout
- /api/stripe/portal
- /api/stripe/webhook (verificación signature)
- Usar secret keys SOLO server
- Webhook: solo log por ahora (hasta DB completa)

Checklist:
- endpoints responden
- webhook valida firma (cuando se pruebe)

Gates:
- lint/typecheck/build

---

## F3.3 — Usage scaffolding (sin IA aún)
Objetivo:
- Tener “medidor” de uso listo.

Debe:
- Helper `getPlanLimits()`
- Helper `getCurrentMonthWindow()`
- UI `/app/billing` muestra barra (aunque sea 0/limit)
- Placeholder: source de uso en DB (hasta migraciones)

Gates:
- lint/typecheck/build

---

# FASE 4 — Cursos/Alumnos + Demo mode + telemetría mínima (cuando DB lista)
> Se ejecuta después de que DB_SCHEMA se implemente (fase C).
> Por ahora no ejecutar hasta completar contratos + DB.

---

# Reglas finales de avance
- No ejecutar fases DB (migraciones, RLS) sin contratos listos en /contracts.
- Orden recomendado:
  1) F0.1, F1.1, F1.2, F1.3
  2) F2.1, F2.2, F2.3
  3) Luego fase C (DB_SCHEMA detallada), luego implementar DB real (migraciones) y volver a F3 para conectar.

---

## Plantilla para docs/CHANGELOG.md (para que Cursor escriba)
En cada fase, agregar:
- Fecha
- Fase ejecutada
- Resumen
- Archivos principales modificados
- Comandos ejecutados y resultados
- Pendientes
