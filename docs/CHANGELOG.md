# CHANGELOG

Este documento registra las fases completadas en el proyecto. Cursor debe actualizarlo al finalizar cada fase según lo estipulado en el RUNBOOK y las CURSOR_RULES.

## Formato del registro
- Fecha
- Fase ejecutada
- Resumen
- Archivos principales modificados
- Comandos ejecutados y resultados
- Pendientes

---

## 2026-03-07
- Fase ejecutada: F1.2 y F1.3
- Resumen: Se inicializó y configuró shadcn/ui con los componentes básicos. Se implementó el menú lateral y barra de navegación responsive con placeholders para pantallas de 4 secciones.
- Archivos principales modificados: `src/app/app/*`, `src/app/page.tsx`
- Comandos ejecutados y resultados: `npx shadcn@latest init`, `pnpm dlx shadcn@latest add button input card dialog sonner`, `pnpm lint`, y comprobación de types. Todos OK.
- Pendientes: Continuar con la **Fase 2** (Auth y Seguridad).

---

## 2026-03-07
- Fase ejecutada: F2.1, F2.2 y F2.3
- Resumen: Se instaló e integró `@supabase/ssr` y librerías necesarias para formularios. Se crearon los clientes de Supabase (browser y server), acciones de autenticación (login, signup, signout), middleware de protección de rutas y las pantallas de Login y Registro.
- Archivos principales modificados: `src/lib/supabase/*`, `src/middleware.ts`, `src/app/actions/auth.ts`, `src/app/login/page.tsx`, `src/app/signup/page.tsx`.
- Comandos ejecutados y resultados: Instalación de dependencias (supabase, hookform, zod), `pnpm lint`, `npx tsc --noEmit` y `pnpm build`. Todos OK tras corregir typings base y limpiar código `any`.
- Pendientes: Continuar con la **Fase 3** (Stripe Billing, webhooks y uso mensual).

---

## 2026-03-07 (Fase 3)
- Fase ejecutada: F3.1, F3.2, F3.3 y Base de Datos Inicial.
- Resumen: Se integró el SDK de Stripe y se crearon los endpoints para Checkout, Portal y Webhook (con validación de firma). Se construyó la pantalla `/app/billing` para mostrar planes de suscripción y uso mensual y se agregó el componente Progress de shadcn. Además, se construyó el esquema inicial de Base de Datos y migración SQL (tablas profiles, subscriptions, usage_events, curses, y students) configurando RLS para separar la data por usuario.
- Archivos principales modificados: `src/lib/stripe.ts`, `src/lib/usage.ts`, `src/app/api/stripe/checkout/route.ts`, `src/app/api/stripe/portal/route.ts`, `src/app/api/stripe/webhook/route.ts`, `src/app/app/billing/page.tsx`, `supabase/migrations/20260307000000_init.sql`, `src/app/app/layout.tsx`.
- Comandos ejecutados y resultados: Instalación de `stripe`, `@stripe/stripe-js`, `date-fns` y comando `pnpm dlx shadcn@latest add progress`. También se repararon advertencias de tipos para aprobar `npx tsc --noEmit` y `pnpm build`.
- Pendientes: Aplicar la migración SQL (`20260307000000_init.sql`) a tu base de datos y comenzar a conectar los flujos de "Curses" y "Students" en UI (Fase base académica).

---

## 2026-03-07 (Fase 4 - Base Académica)
- Fase ejecutada: F4.1, F4.2 (Gestión de Cursos y Alumnos)
- Resumen: Se construyó la funcionalidad MVP de la Base Académica. Se crearon los Server Actions de Next.js para poder hacer operaciones CRUD a las tablas de `courses` y `students` verificando el RLS del profesor activo. La página `/app/cursos` ahora funciona como panel para listar cursos, y la ruta iterativa `/app/cursos/[id]` sirve para ver detalles y agregar a los estudiantes del curso.
- Archivos principales modificados: `src/app/actions/courses.ts`, `src/app/actions/students.ts`, `src/app/app/cursos/page.tsx`, `src/app/app/cursos/[id]/page.tsx`, `src/components/courses/new-course-modal.tsx`, `src/components/courses/new-student-modal.tsx`.
- Comandos ejecutados y resultados: Se importaron componentes shadcn (table, select, label). Validaciones completadas: `pnpm lint`, `typecheck` y `build` 100% OK.
- Pendientes: Comenzar la **Fase 5 (IA y Generación de Informes)**: Cargar perfil de estilo y conectar OpenAI.

---

## 2026-03-07 (Fase 5 - Perfil de Estilo con Gemini)
- Fase ejecutada: F5.1 Perfil de Estilo del Profesor (integración IA).
- Resumen: Se instaló el SDK oficial de Google Gemini (`@google/genai`) y se creó el endpoint `/api/ai/style-profile` que recibe muestras de texto y devuelve un perfil lingüístico en JSON (tono, formalidad, frases comunes, dos/donts). Se crearon las acciones de servidor para guardar/leer perfiles en las tablas `style_profiles` y `style_samples`. Se construyó el componente `StyleProfileWizard` y la página `/app/estilo` con wizard interactivo para pegar textos, analizar con IA, y guardar el resultado. Migración SQL creada para las tablas de estilo con RLS.
- Archivos principales: `src/app/api/ai/style-profile/route.ts`, `src/app/actions/style.ts`, `src/components/style/style-profile-wizard.tsx`, `src/app/app/estilo/page.tsx`, `supabase/migrations/20260307000001_style_profiles.sql`, `src/app/app/layout.tsx`.
- Gates: `pnpm lint` ✅, `npx tsc --noEmit` ✅, `pnpm build` ✅.
- Pendientes: Aplicar migración `20260307000001_style_profiles.sql` en Supabase y probar el flujo completo. Luego avanzar a **Fase 6 (Informes con Estilo + Export)**.

---

## 2026-03-07 (Fase 6 - Informes con Estilo + Export)
- Fase ejecutada: F6 Informes con IA + Export PDF.
- Resumen: Se creó la tabla `documents` (migración `20260307000002_documents.sql`) con RLS. Se implementó el endpoint `/api/ai/report` que toma curso, alumno, tipo de informe y contexto libre, busca el perfil de estilo del profesor en BD, y genera un informe humanizado con Gemini. Se creó un wizard de 3 pasos (`ReportWizard`) con selectores de curso/alumno, campo de contexto, generación IA, edición inline del texto, botón de copiar, export a PDF (vía ventana de impresión), y guardado en historial. La página `/app/informes` muestra el wizard y el historial de informes previos.
- Archivos principales: `supabase/migrations/20260307000002_documents.sql`, `src/app/actions/documents.ts`, `src/app/api/ai/report/route.ts`, `src/app/api/students/route.ts`, `src/components/reports/report-wizard.tsx`, `src/app/app/informes/page.tsx`.
- Gates: `pnpm lint` ✅, `npx tsc --noEmit` ✅, `pnpm build` ✅.
- Pendientes: Aplicar migración `20260307000002_documents.sql` en Supabase. Luego Fase 7 (Evaluación Asistida con Rúbricas).

---

## 2026-03-07 (Fase 7 - Evaluación Asistida con Rúbricas)
- Fase ejecutada: F7 Evaluación con Rúbricas + IA.
- Resumen: Se crearon las tablas `rubrics` y `assessments` (migración `20260307000003_rubrics_assessments.sql`) con RLS. Se implementó el endpoint `/api/ai/grading` que acepta criterios de rúbrica y la respuesta del alumno, y devuelve nota sugerida, justificación, fortalezas, áreas de mejora y retroalimentación empática. Se construyó el `RubricBuilder` (crear rúbricas con criterios dinámicos) y el `AssessmentWizard` (wizard de 3 pasos: configurar → pegar respuesta → ver resultados con nota ajustable por el profesor). La página `/app/evaluar` integra ambos componentes más historial de evaluaciones previas.
- Archivos principales: `supabase/migrations/20260307000003_rubrics_assessments.sql`, `src/app/actions/rubrics.ts`, `src/app/actions/assessments.ts`, `src/app/api/ai/grading/route.ts`, `src/components/grading/rubric-builder.tsx`, `src/components/grading/assessment-wizard.tsx`, `src/app/app/evaluar/page.tsx`.
- Gates: `pnpm lint` ✅, `npx tsc --noEmit` ✅, `pnpm build` ✅.
- Pendientes: ~~Aplicar migración~~ ✅ Aplicada. ~~Fase 8~~ ✅ Completada.

---

## 2026-03-14 (Fase 8 - Comunicaciones a Apoderados)
- Fase ejecutada: F8 Comunicaciones a Apoderados (M6 — último módulo MVP).
- Resumen: Se creó la tabla `messages` (migración `20260307000004_messages.sql`) con RLS, aplicada directamente en Supabase. Se implementó el endpoint `/api/ai/message` que genera mensajes humanizados con Gemini, soportando 6 tipos de mensaje (felicitación, aviso, atraso, refuerzo, reunión, conducta) y 3 tonos (formal, neutral, cercano), integrando el perfil de estilo del profesor si existe. Se construyó el `MessageWizard` (wizard de 3 pasos: configurar motivo/tono/curso/alumno → agregar contexto → ver/editar/copiar/guardar resultado). La página `/app/comunicaciones` integra el wizard más historial de mensajes previos.
- Archivos principales: `supabase/migrations/20260307000004_messages.sql`, `src/app/actions/messages.ts`, `src/app/api/ai/message/route.ts`, `src/components/messages/message-wizard.tsx`, `src/app/app/comunicaciones/page.tsx`.
- Gates: `tsc --noEmit` ✅, `next build` ✅ (compiled successfully, todas las rutas generadas).
- Pendientes: **MVP COMPLETO** 🎉. Todos los módulos M1–M6 están implementados. Próximos pasos opcionales: M7 Memoria pedagógica, M8 Anti-error, mejoras de UX, deploy a producción.
