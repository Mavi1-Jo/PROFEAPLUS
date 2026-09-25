# Auditoría: Mejoras UX, IA, Admin e Interconexión de Módulos (PROMPT 17.0)

**Fecha:** 2026-06-11
**Estado:** Completada
**Objetivo:** Diagnóstico profundo de los reportes del usuario para definir la estrategia técnica antes de implementar código.

## 1. Módulo "Mis planificaciones semanales y mensuales"
**Reporte:** La vista actual es poco intuitiva. El usuario espera una interfaz tipo calendario. Hay muchos datos y la paginación no ayuda a encontrar clases específicas. Faltan opciones de búsqueda.

**Diagnóstico:**
- **Vista Actual:** La lista (`MonthlyPlanList` y `WeeklyPlanList`) se presenta en formato de tarjetas o lista paginada vertical, lo cual no da visibilidad a nivel de calendario.
- **Buscador:** No existe un buscador client-side o server-side en `src/components/monthly-planning/monthly-plan-list.tsx`. 
- **Ruta Estratégica (Próximos Prompts):**
  - Implementar un buscador rápido (client-side) para las vistas actuales.
  - Diseñar y desarrollar un nuevo componente de vista "Calendario Mensual" que permita agrupar los planes por semana/mes.

## 2. Preparación de Pruebas: Falla en Generación IA
**Reporte:** La IA funciona bien en "Planificación semanal" pero en "Preparación de pruebas" no genera el blueprint ni las preguntas.

**Diagnóstico:**
- **Diferencia de Arquitectura:** 
  - `Planificación Mensual/Semanal` usa directamente el SDK `@google/genai` con `ai.models.generateContent` e incluye soporte nativo para esquemas JSON usando `Type.OBJECT`.
  - `Preparación de Pruebas` (`src/app/actions/test-prep.ts`) delega en `generateGeminiTextForTestPrepBlueprint` que tiene un fallback a REST propenso a errores y depende de la variable `GEMINI_MODEL_TEST_PREP_BLUEPRINT` (que podría estar apuntando a un modelo inválido o deprecado).
- **Ruta Estratégica (Próximos Prompts):**
  - Eliminar el fallback REST en `test-prep.ts`.
  - Homologar el uso del SDK y la selección del modelo (`gemini-2.5-flash`) de Planificación a Preparación.

## 3. Descarga de Documentos en Preparación de Pruebas
**Reporte:** Falta el botón de descarga en el módulo "Preparación de pruebas".

**Diagnóstico:**
- Los componentes de exportación (`TestPrepExportPanel`) existen, pero puede que no se estén renderizando si el estado del documento no es el correcto, o la exportación a PDF/DOCX no está activa o linkeada correctamente en la vista de detalle.
- **Ruta Estratégica (Próximos Prompts):**
  - Revisar y rehabilitar el botón de descarga (`TestPrepExportPanel`) para exportar a DOCX / PDF.

## 4. Modal de Login / UX de Sesión
**Reporte:** Cuando el token caduca o se cierra sesión, en vez del modal de advertencia, redirige a una página vacía o completa (full screen) de login, rompiendo la UX.

**Diagnóstico:**
- La acción `signout` en `src/app/actions/auth.ts` fuerza un `redirect("/login")`.
- En Next.js App Router, `redirect` causa una recarga completa, llevando al usuario fuera de la app (a `/login`).
- **Ruta Estratégica (Próximos Prompts):**
  - Modificar el flujo de desautenticación para limpiar el token (logout) pero redirigir a `/app` o mantener al usuario en la página, disparando el trigger del modal de autenticación (AuthModalTrigger) en su lugar.

## 5. Panel Administrativo Inaccesible (Usuario Jorge)
**Reporte:** El panel en `/app/admin/usage` existe pero no es visible en el menú (aparece escondido o bloqueado para Jorge).

**Diagnóstico:**
- En `src/lib/admin-access.ts`, la lógica busca en `admin_users` de la DB y, como fallback, en `process.env.ADMIN_EMAIL_ALLOWLIST`.
- El archivo `.env.local` NO define `ADMIN_EMAIL_ALLOWLIST`, por tanto, el correo `former-admin@example.test` no es reconocido localmente ni en STAGING como administrador a menos que esté insertado manualmente en la BD.
- **Ruta Estratégica (Próximos Prompts):**
  - Agregar `former-admin@example.test` al archivo `.env.local` y documentar cómo insertarlo en la tabla `admin_users` de Supabase.

## 6. Interconexión Inexistente
**Reporte:** No hay interconexión entre "Planificación", "Preparación de Pruebas" y "Evaluación".

**Diagnóstico:**
- En `evaluations`, la estructura `CreateEvaluationInput` y la base de datos no poseen relaciones (`foreign keys`) como `monthly_plan_id` o `test_prep_id`. Son silos independientes.
- **Ruta Estratégica (Próximos Prompts):**
  - Planificar esquemas o campos virtuales (`source_plan_id`) en Evaluaciones para vincular material generado.

---
**Nota Técnica:** Ningún archivo de código ha sido modificado en esta fase de auditoría. MercadoPago y Producción siguen intactos.
