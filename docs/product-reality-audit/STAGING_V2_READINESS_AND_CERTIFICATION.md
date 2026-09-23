# PROFE A+ — STAGING v2 — CERTIFICACIÓN FINAL Y CIERRE DE ENTORNO

**Fecha:** 2026-09-23  
**Estado Final de Staging:** `STAGING_CERTIFIED=true`  
**Validación Externa:** `READY_FOR_EXTERNAL_VALIDATION=true`  
**Producción Gate:** `READY_FOR_PRODUCTION=false` (Producción permanece bloqueada e intocada)  
**Revisión Visual Humana:** `OWNER_STAGING_VISUAL_REVIEW=PASS` (`CANONICAL_UI_RECOGNIZED=true`)  
**SHA Canónico de Cierre:** `43fc21abbe4e0fa439a615f17090ec72cd74a0ce`  
**Branch:** `feature/aiorch-eco-p0-telemetry`  
**Auditoría Técnica:** `STAGING_V2_TECHNICAL_AUDIT=PASS`  
**Blockers:** `BLOCKER_BUGS=0` | `UNEXPECTED_API_5XX=0`  

---

## 1. HISTORIA CRONOLÓGICA COMPLETA DEL CICLO STAGING v2

1. **Primer Intento de Staging:**
   - Despliegue inicial cancelado por orden del owner al detectarse inconsistencia visual (tema inicial en blanco por `defaultTheme="system"`).
2. **Incidente Visual y Diagnóstico Forense:**
   - La causa raíz fue identificada: `defaultTheme="system"` provocaba renderizado en modo claro en navegadores con preferencia de sistema claro.
3. **Reparación Canónica del Tema:**
   - Se corrigió `defaultTheme="dark"` manteniendo toggle manual y persistencia `localStorage`.
   - Se añadieron tests focalizados en `tests/e2e/theme-guard.spec.ts`.
   - Commit `c95f018` y `9387b33`. El owner realizó revisión visual humana y aprobó (`OWNER_VISUAL_REVIEW=PASS`).
4. **Despliegue Staging v2 y Detección de Blocker SSR (`/app/cursos`):**
   - Se desplegó en Vercel Preview sobre commit `9387b33`.
   - Se verificaron 90/90 migraciones en Supabase Staging (`jbwbmdvuqxiladqdtjcq`), Auth sintético, RLS multi-inquilino y Storage.
   - En auditoría de rutas, `/app/cursos` arrojó error de servidor Next.js 15+: `Attempted to call buttonVariants() from the server but buttonVariants is on the client`.
5. **Reparación Arquitectónica del Boundary SSR/RSC:**
   - Se extrajo `buttonVariants` a un módulo server-safe sin directiva `"use client"`: `src/components/ui/button-variants.ts`.
   - Se delegó `src/components/ui/button.tsx` al helper y se actualizó `/app/cursos` y las 3 rutas de rúbricas.
   - Se añadió test unitario de regresión: `tests/unit/courses-server-boundary.test.tsx`.
   - Commits `9f27529` y `43fc21a`.
6. **Recertificación Técnica y Re-despliegue:**
   - Se publicó a remoto y Vercel desplegó `https://profeaplus-fbniwfd9j-mavi-innovaitions-projects.vercel.app` (SHA `43fc21a`).
   - La suite Playwright completa pasó 6/6 tests (0 blockers, 0 errores 5xx, `/app/cursos` HTTP 200).
7. **Revisión Humana del Owner (`OWNER_STAGING_VISUAL_REVIEW=PASS`):**
   - El owner inspeccionó visualmente el entorno remoto en vivo y otorgó confirmación explícita de aprobación y reconocimiento de UI canónica.
8. **Rotación Segura de Secretos de Staging:**
   - Vercel Protection Bypass rotado en la API del proyecto: token antiguo invalidado y revocado; nuevo token regenerado y configurado en `.env.local`.
   - Contraseñas de usuarios sintéticos (`synthetic.teacher.a.staging@profeaplus.test` y `synthetic.teacher.b.staging@profeaplus.test`) rotadas en Supabase Staging Auth.
   - Verificado que las credenciales antiguas son rechazadas y las nuevas autentican correctamente.
9. **Certificación Final:**
   - Ejecución de smoke focal Playwright tras rotación: 6/6 tests aprobados.
   - Escaneo de secretos en git-tracked: 0 secretos hardcodeados.

---

## 2. MATRIZ DE AISLAMIENTO FÍSICO DE ENTORNOS

| Capa | Staging (Certificado) | Producción (INTOCABLE) | Estado |
| :--- | :--- | :--- | :--- |
| **Vercel** | Preview / Branch `feature/aiorch-eco-p0-telemetry` | Dominio de Producción | Aislado |
| **Supabase Ref** | `jbwbmdvuqxiladqdtjcq` (`ACTIVE_HEALTHY`) | `pajhtlpltxbaobkuxajm` (Unlinked, INACTIVE) | Aislado, 0 cruce |
| **Base de Datos** | Supabase Cloud `us-west-1` (Staging) | Supabase Cloud (Producción) | Intocada |
| **Auth** | Usuarios sintéticos `@profeaplus.test` | Usuarios reales de producción | Aislado |
| **Storage** | Bucket staging `test-prep-exports` | Buckets productivos | Intocado |
| **MercadoPago** | Sandbox | Producción MercadoPago | Intocado |
| **Google OAuth** | SAFE-OFF / Mock | Producción Google OAuth | Intocado |
| **Email / SMTP** | SAFE-OFF | Producción SMTP | Intocado |

* `PRODUCTION_DATABASE_TOUCHED=false`
* `PRODUCTION_STORAGE_TOUCHED=false`
* `PRODUCTION_AUTH_TOUCHED=false`
* `PRODUCTION_DEPLOYMENT_PERFORMED=false`
* `PRODUCTION_SECRETS_USED=false`
* `REAL_PII_USED=false`
* `REAL_EXTERNAL_MESSAGES_SENT=0`
* `REAL_PAYMENTS_CREATED=0`

---

## 3. AUDITORÍA DE MIGRACIONES Y ESQUEMA STAGING

* **Migraciones Repo:** 90 (`20260301000001_initial_schema.sql` a `20260714000090_evaluation_grades_feedback.sql`).
* **Migraciones Aplicadas en Staging:** 90.
* **Schema Drift:** `STAGING_SCHEMA_DRIFT=false`.

---

## 4. EVIDENCIA DE ROTACIÓN DE SECRETOS (SIN EXPONER VALORES)

* `VERCEL_BYPASS_ROTATED=true`
* `OLD_VERCEL_BYPASS_INVALIDATED=true`
* `OLD_VERCEL_BYPASS_REJECTED=true` (HTTP 302 a Vercel SSO al intentar usar el bypass anterior)
* `NEW_VERCEL_BYPASS_WORKS=true` (HTTP 200 con el nuevo bypass)
* `SYNTHETIC_PASSWORD_ROTATED=true`
* `ALL_EXPOSED_SYNTHETIC_PASSWORDS_ROTATED=true` (Teacher A y Teacher B rotados)
* `OLD_SYNTHETIC_PASSWORD_REJECTED=true` (Rechazo de autenticación con contraseña anterior)
* `NEW_SYNTHETIC_CREDENTIALS_WORK=true` (Autenticación exitosa con nuevas credenciales)
* `TRACKED_SECRET_SCAN=PASS`
* `HARDCODED_STAGING_SECRETS=0`

---

## 5. RESUMEN DE COBERTURA FUNCIONAL EN STAGING

* **Tema Canónico:** Primera visita en Dark mode, persistencia tras recarga, toggle Light/Dark funcional.
* **Flujo Docente (Golden Path):**
  - Dashboard (`/app`): 200 OK.
  - Cursos (`/app/cursos`): 200 OK, boundary SSR reparado, shortcut Classroom funcional.
  - Estudiantes (`/app/estudiantes`): 200 OK.
  - Planificación mensual (`/app/planificacion-mensual`): 200 OK.
  - Evaluaciones (`/app/evaluaciones`): 200 OK.
  - Alertas tempranas (`/app/alertas`): 200 OK.
  - Documentos / Evidencias (`/app/documentos-institucionales`): 200 OK.
  - Comunicaciones (`/app/comunicaciones`): 200 OK.
  - Calendario (`/app/calendario`): 200 OK.
  - Configuración País (`/app/configuracion/pais`): 200 OK (Baseline Chile).
  - Portal ARCOP (`/privacidad/solicitud-arcop`): 200 OK.
* **Centro de Automatizaciones:**
  - Catálogo completo verificado en DOM: 29 plantillas (12 MF, 14 RF, 3 HERO).
  - Flow Builder visual (`FlowBuilderModal`): apertura, toolbar, lienzo de pasos, fallback móvil accesible sin drag-and-drop, cierre limpio.
* **Presupuesto de Errores del Navegador:**
  - `UNCAUGHT_JS_ERRORS=0`
  - `HYDRATION_ERRORS=0`
  - `FAILED_NETWORK_REQUESTS=0`
  - `STATIC_ASSET_FAILURES=0`
  - `UNEXPECTED_API_5XX=0`
  - `BLOCKER_BUGS=0`

---

## 6. DICTAMEN FINAL DE CIERRE

El entorno Staging v2 de PROFE A+ cumple con todos los requisitos funcionales, arquitectónicos, de seguridad y de revisión humana establecidos.

* `STAGING_CERTIFIED=true`
* `READY_FOR_EXTERNAL_VALIDATION=true`
* `READY_FOR_PRODUCTION=false`
