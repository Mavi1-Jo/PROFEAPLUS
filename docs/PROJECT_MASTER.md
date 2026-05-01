# PROJECT_MASTER — Teacher SaaS (ProjectName placeholder)
Versión: v0.1
Idioma base: Español (Chile / LatAm)
Objetivo: Construir un SaaS autogestionable por profesores que automatice informes, calificación asistida con rúbricas, y comunicaciones a apoderados, usando OpenAI; con suscripciones mensuales (Stripe) y base de datos segura (Supabase).

---

## 0. Contexto (para alguien que no sabe nada)
Este proyecto es una plataforma web (usable en celular y computador) que ayuda a profesores a ahorrar tiempo en tareas repetitivas:
- Redactar informes (con el estilo personal del profesor).
- Calificar trabajos/pruebas apoyándose en una rúbrica (con sugerencia, justificación y feedback).
- Redactar comunicaciones a apoderados (con tono empático y profesional).
El profesor NO configura flujos, NO programa, NO integra sistemas. Solo usa botones simples.

La plataforma se financia por suscripción mensual (planes). Se busca retención alta con:
- Ahorro de tiempo real
- Calidad de textos “humanos”
- Historial
- Protección “anti-error” (futuro)
- Memoria pedagógica del alumno (futuro)

---

## 1. Principios clave del producto (NO negociables)
1) Simplicidad extrema:
   - Un profesor debe entenderlo en 10 minutos.
   - Menú con máximo 4 secciones principales.
   - Cada tarea en un “wizard” de 2–4 pasos y un botón final “Generar”.

2) IA como asistente, no reemplazo:
   - El profesor siempre puede editar o ajustar.
   - En calificaciones, la decisión final siempre la toma el profesor.

3) Textos humanizados:
   - Español natural, profesional, empático.
   - Evitar frases robóticas repetitivas.
   - Adaptación al estilo del profesor (sin copiar literalmente textos privados).

4) Seguridad y privacidad:
   - Datos segregados por usuario (RLS).
   - Minimización: guardar lo necesario.
   - Service role nunca expuesto al frontend.

5) Rentabilidad y control de costos:
   - Límites mensuales por plan.
   - Registro de uso (usage events).
   - Modelos OpenAI “quality” y “fast” según tarea.

---

## 2. Público objetivo y propuesta de valor
Público inicial: profesores individuales de Chile (básica/media), autogestionables.
Propuesta de valor principal:
- “Ahorra horas semanales y reduce estrés: informes, calificaciones y mensajes listos en segundos, con tu estilo.”

---

## 3. Stack tecnológico (profesional y costo-eficiente)
Frontend:
- Next.js (App Router) + TypeScript
- TailwindCSS
- shadcn/ui
- React Hook Form + Zod
- TanStack Query (si se requiere, opcional MVP)

Backend:
- Next.js server actions / route handlers
- Supabase Postgres (DB) + Auth + Storage
- Stripe (suscripciones)
- OpenAI API (generación)

Observabilidad / producto:
- Mínimo: tabla usage_events + events internos.
- Recomendado: PostHog (opcional) o analítica simple en DB.

---

## 4. Reglas de UX/UI (cómo debe verse y sentirse)
Menú (4):
1) Informes
2) Evaluar
3) Comunicaciones
4) Cursos y Alumnos

Reglas UI:
- Responsive primero (mobile-first).
- Botones grandes, textos claros.
- “Estado” visible: cargando, listo, error.
- Siempre mostrar “Puedes editar esto antes de guardar/enviar”.

---

## 5. Modelo de negocio (planes)
Planes sugeridos (ajustables):
- Free: prueba limitada (sin estilo personalizado, sin export)
- Pro: estilo personal + export + rúbricas + más generaciones
- Premium: incluye módulos de retención futura (memoria/anti-error) + más generaciones

Límites (ejemplo):
- Free: 10 acciones/mes
- Pro: 200 acciones/mes
- Premium: 600 acciones/mes
Acción = generar (informe/evaluación/mensaje).

Nota: incluir opción anual (opcional) para bajar churn y mejorar caja.

---

## 6. Módulos del producto (MVP + expansión)
### MVP (lo mínimo vendible)
M1 Auth + Billing + Paywall + Usage
M2 Cursos/Alumnos (base académica)
M3 Estilo del profesor (aprender estilo)
M4 Informes con estilo + export
M5 Evaluación asistida con rúbrica + sugerencia + justificación + feedback
M6 Comunicaciones a apoderados (export/copiar)

### Expansión (mejora retención)
M7 Memoria pedagógica del alumno (resumen evolutivo)
M8 Anti-error (revisa tono/ambigüedad/inconsistencias antes de enviar)
M9 Demo mode (incluido desde MVP): datos de ejemplo para ver valor en 2 minutos
M10 Telemetría de producto (incluido desde MVP): eventos clave de uso

---

## 7. “Demo Mode” (mejora de conversión) — requerido en MVP
Objetivo: que un profesor nuevo pruebe valor sin configurar nada.
Acción:
- Botón “Probar con datos de ejemplo”.
- Crea: 1 curso + 5 alumnos + 1 rúbrica ejemplo + muestra 1 informe demo.
- No requiere OpenAI si no hay API key (pero idealmente sí en producción).
- Demo solo para ese usuario, aislado.

---

## 8. Prompting (núcleo IP) — versionado obligatorio
Estructura de prompts en `/prompts/v1/`:
- `style_profile.json`
- `report.json`
- `grading.json`
- `message.json`

Cada prompt define:
- propósito
- inputs
- constraints
- salida en JSON (structured)
- ejemplos (mínimos)

Regla: cualquier cambio importante crea `v2` y no rompe v1 (compatibilidad).

---

## 9. Seguridad / Privacidad / Legal mínimo viable (Chile + expansión)
- Mostrar checkbox de consentimiento en onboarding:
  “Declaro que tengo autorización para procesar datos ingresados…”
- Minimización: no solicitar RUT.
- Permitir borrar cursos/alumnos/documentos.
- Mantener logs de uso sin contenido sensible.
- No decisiones automáticas finales: el profesor confirma calificación final.

---

## 10. Contratos (para no romper nada)
Contratos obligatorios:
- DB_SCHEMA (tablas/campos/índices/policies)
- PROMPTS_SCHEMA (formatos de salida JSON)
- API_SCHEMA (endpoints internos: stripe webhook, checkout, portal, openai wrapper)

Regla:
- No renombrar columnas en MVP. Si cambia algo: agregar columnas nuevas + migración + backfill + deprecación.

---

## 11. Fases de ejecución (alto nivel)
Este proyecto se ejecuta por fases pequeñas, con gates de calidad.

FASE 0: Setup (ya hecho por usuario: claves, env, cuentas)
FASE 1: Bootstrap repo + UI base + Auth + RLS base
FASE 2: Stripe + Billing + Webhooks + Paywall + Usage
FASE 3: Cursos/Alumnos + Demo Mode + Telemetría mínima
FASE 4: Estilo del profesor (embeddings + perfil) + Prompts v1
FASE 5: Informes con estilo + export
FASE 6: Evaluación asistida + rúbricas
FASE 7: Comunicaciones + tono + export
FASE 8+: Expansiones (memoria/anti-error/integraciones)

---

## 12. Definition of Done (DoD) — qué significa “listo”
Cada fase está lista solo si:
- `pnpm lint` pasa
- `pnpm typecheck` pasa
- `pnpm build` pasa
- Migraciones aplican sin errores
- RLS validado (no fuga entre usuarios)
- UI usable en móvil
- CHANGELOG actualizado

---

## 13. FASES DETALLADAS (lo que Cursor debe ejecutar)
> Estas fases se ejecutan a través del RUNBOOK. Cada fase tiene un objetivo y una lista de puntos concretos.

### FASE 1 — Bootstrap + Auth + Base UI
Objetivo:
- Crear proyecto Next.js, UI base y flujo de login/registro.

Puntos:
1) Crear Next.js + TS + Tailwind + shadcn/ui.
2) Crear layout con menú 4 secciones (solo skeleton).
3) Implementar login/signup con Supabase Auth.
4) Proteger rutas `/app/**` con middleware.
5) Crear `.env.example` y README mínimo.
6) Crear estructura de docs/contracts/prompts.

Checks:
- build ok
- login/signup ok

---

### FASE 2 — DB base + RLS + Stripe + Usage
Objetivo:
- Tablas mínimas, RLS, Stripe checkout/portal/webhook, plan en profile, y límites de uso mensuales.

Puntos:
1) Migraciones: profiles, subscriptions, usage_events.
2) Trigger para crear profiles automáticamente.
3) RLS policies correctas.
4) Stripe endpoints:
   - /api/stripe/checkout
   - /api/stripe/portal
   - /api/stripe/webhook
5) Webhook actualiza `subscriptions` + `profiles.plan`.
6) Implementar pantalla `/app/billing` con plan y uso.
7) Implementar guard `assertWithinPlanLimit`.

Checks:
- RLS ok
- webhook ok (en test)
- uso mensual visible

---

### FASE 3 — Cursos/Alumnos + Demo Mode + Telemetría mínima
Objetivo:
- CRUD cursos/alumnos y botón de demo; registrar eventos básicos.

Puntos:
1) Migraciones: courses, students.
2) RLS policies con checks de pertenencia.
3) UI CRUD simple.
4) Botón “Probar con datos de ejemplo” que crea seed para ese usuario.
5) Telemetría mínima: guardar eventos en usage_events (o tabla event_log opcional).

Checks:
- CRUD ok
- demo crea datos
- no fuga usuarios

---

### FASE 4 — Estilo del profesor (M3) + Prompts v1
Objetivo:
- Subir ejemplos de texto, generar “perfil de estilo” y guardarlo.

Puntos:
1) Tablas: style_profiles, style_samples (y vector embeddings).
2) UI: “Aprender mi estilo” (subir 3–5 textos).
3) OpenAI: extraer estilo en JSON y embeddings.
4) Guardar resumen estilo + embedding.
5) Implementar caching y límites (consume usage).

Checks:
- estilo se genera
- queda guardado y reutilizable

---

### FASE 5 — Informes con estilo (M4) + export
Objetivo:
- Generar informes usando perfil de estilo, guardar historial, exportar.

Puntos:
1) Tabla documents.
2) UI wizard informes (tipo, curso, alumno opcional, contexto).
3) Generación OpenAI con salida JSON -> render humano.
4) Export PDF y/o Doc (mínimo: PDF).
5) Guardar en storage exports + signed URL.

Checks:
- informe generado y guardado
- export funciona

---

### FASE 6 — Evaluación asistida (M5)
Objetivo:
- Rúbricas y evaluación con sugerencia de nota y feedback.

Puntos:
1) Tablas: rubrics, assessments.
2) UI: crear rúbrica (simple JSON form o builder).
3) UI: evaluar (pegar respuestas).
4) OpenAI: sugerir nota + justificación + feedback.
5) Profesor ajusta nota final y guarda.

Checks:
- evaluación completa
- profesor puede ajustar

---

### FASE 7 — Comunicaciones (M6)
Objetivo:
- Mensajes humanizados a apoderados con tono, export/copy.

Puntos:
1) Tabla messages.
2) UI wizard comunicaciones.
3) OpenAI genera mensaje por tipo y tono.
4) Botón copiar, y guardar historial.

Checks:
- mensajes listos y guardados

---

## 14. Notas finales
- Nombre final del producto se decide al final. Todo debe usar ProjectName en textos y permitir cambio fácil.
- La prioridad es vender MVP con M3–M6 listos y precios definidos.
