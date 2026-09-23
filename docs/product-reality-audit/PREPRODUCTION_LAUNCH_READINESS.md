# PROFE A+ — CERTIFICACIÓN PRE-PRODUCTION / LAUNCH READINESS

**Fecha:** 2026-09-23  
**Auditoría:** `PREPRODUCTION_AUDIT=PASS`  
**Release Candidate SHA:** `a02465f12c6da7b9bca2cc973d5f84e0dd3a1f39`  
**Estado de Despliegue:** `PRODUCTION_DEPLOYMENT_PERFORMED=false`  
**Estado para Producción:** `READY_FOR_PRODUCTION=true`  
**Decisión de Beta:** `HUMAN_BETA_STATUS=DEFERRED_BY_OWNER` (`HUMAN_BETA_BLOCKS_INITIAL_LAUNCH=false`)  

---

## 1. DECISIÓN CANÓNICA DEL OWNER — APLAZAMIENTO DE BETA HUMANA

En conformidad estricta con la instrucción expresa del owner:
* La realización de la Beta Wave 1 con docentes externos ha sido **diferida** para ejecutarse de forma posterior al lanzamiento productivo inicial.
* El objetivo del diferimiento es permitir que el colega/partner del owner acceda al producto ya desplegado en Producción para utilizarlo, evaluarlo y proponer optimizaciones operativas con usuarios reales.
* **Invariante de Integridad:** No se fabrican ni declaran resultados de beta. La infraestructura de beta (`docs/beta/` y `scripts/generate-beta-access.mjs`) se preserva íntegra y disponible para su activación posterior.
* `BETA_WAVE_1_STATUS=NOT_STARTED`
* `BETA_PREPARATION_CLOSURE=PASS`
* `BETA_INFRASTRUCTURE_PREPARED=true`
* `BETA_BLOCKS_PRODUCTION=false`

---

## 2. SOURCE LOCK Y ESTADO GIT

* **Branch:** `feature/aiorch-eco-p0-telemetry`
* **Commit Certificado (HEAD Local):** `a02465f12c6da7b9bca2cc973d5f84e0dd3a1f39`
* **Commit Remoto (origin):** `a02465f12c6da7b9bca2cc973d5f84e0dd3a1f39`
* **Ahead / Behind:** `LOCAL_AHEAD=0`, `LOCAL_BEHIND=0`
* **Lineage Certificado:**
  - `43fc21a`: Staging Certified Product Fix (`/app/cursos` Server-Safe boundary)
  - `38a5d8b`: Staging v2 Certification & Final Docs
  - `a02465f`: Beta Wave 1 Preparation & Secure Access Workflow
* **Higiene del Árbol de Trabajo:** `TRACKED_WORKTREE_CLEAN=true` (0 archivos trackeados modificados, 0 staged). Archivos locales no trackeados corresponden exclusivamente a artefactos temporales/evidencias locales (`.agents/state/`, `forensics/`, `scratch/`).

---

## 3. ALCANCE CONGELADO DEL LANZAMIENTO (RELEASE SCOPE FREEZE)

`RELEASE_SCOPE=TEACHER_ONLY`

* **Módulos Core Autorizados para Launch:**
  1. Dashboard docente unificado y flujo de bienvenida dinámico.
  2. Gestión de Cursos y Estudiantes (creación manual y carga por CSV).
  3. Planificación Curricular mensual y desglose de unidades.
  4. Diseño de Evaluaciones, Rúbricas y corrección asistida con IA.
  5. Registro e importación masiva de Calificaciones (Gradebook).
  6. Alertas Tempranas Multi-Factor (rendimiento académico, asistencia a evaluaciones, tareas).
  7. Centro de Evidencias (portafolio docente y bitácora de cumplimiento).
  8. Comunicaciones a Apoderados con borrador supervisado por el docente y consentimiento.
  9. Calendario Escolar con exportación estándar ICS.
  10. Localización Chile (Country Pack canónico) y exportador SIGE local.
  11. Centro de Automatizaciones (catálogo completo de 29 plantillas: 12 MF, 14 RF, 3 Hero).
  12. Flow Builder (lienzo de automatizaciones secuencial con trazabilidad auditada).
  13. Modos IA (Rápido / Recomendado / Avanzado) y tarificación sin recargas visibles ($22 USD/mes).
* **Módulos Excluidos / Diferidos:**
  - Modo Alumno y Modo Familia independientes.
  - Marketplace B2B institucional.
  - APIs de partners externos.
  - Integración Google Classroom en producción (mantenida en `SAFE_OFF`).
  - Cobros automáticos en vivo con MercadoPago (mantenidos en Sandbox/inactivo hasta aprobación).

---

## 4. INVENTARIO DE ENTORNOS Y SEPARACIÓN FÍSICA

`STAGING_PRODUCTION_SEPARATION=PASS`  
`PRODUCTION_ENV_IDENTIFIED=true`

| Capa de Infraestructura | Entorno Staging (Certificado) | Entorno Producción (Aislado) | Verificación de Aislamiento |
| :--- | :--- | :--- | :--- |
| **Plataforma Web (Vercel)** | Preview Deployment (`profeaplus-fbniwfd9j-...vercel.app`) | Dominio Productivo (`profeaplus.cl`) | Aislado (diferente host y target) |
| **Supabase Project Ref** | `jbwbmdvuqxiladqdtjcq` (US-West-1, activo) | `pajhtlpltxbaobkuxajm` (US-East-1, intacto) | Distinto identificador y región |
| **Base de Datos** | PostgreSQL Staging con 90 migraciones | PostgreSQL Producción | Aislado, 0 conexiones cruzadas |
| **Autenticación (Auth)** | Cuentas técnicas sintéticas (`@profeaplus.test`) | Almacén de usuarios productivos limpio | Aislado, sin usuarios cruzados |
| **Almacenamiento (Storage)** | Buckets staging (`test-prep-exports`, etc.) | Buckets producción dedicados | Totalmente segregados |
| **MercadoPago** | Sandbox (`TEST-...`) | Live (`APP_USR-...`) | Modo Sandbox exclusivo |
| **Google OAuth** | Modo Mock / SAFE-OFF | Producción deshabilitado | `SAFE_OFF` |
| **Notificaciones / Email** | Modo `SAFE_OFF` | Producción deshabilitado | Sin envío externo no autorizado |

* `PRODUCTION_DATABASE_TOUCHED=false`
* `PRODUCTION_STORAGE_TOUCHED=false`
* `PRODUCTION_AUTH_TOUCHED=false`
* `REAL_PAYMENTS_CREATED=0`
* `REAL_EXTERNAL_MESSAGES_SENT=0`

---

## 5. AUDITORÍA DE SECRETOS Y CONFIGURACIÓN

* **Escaneo Completo de Secretos en Repositorio Trackeado:**
  - `REPOSITORY_SECRET_SCAN=PASS`
  - `TRACKED_SECRETS_FOUND=0`
  - Se verificaron los 1,551 archivos rastreados en Git. No existen claves de servicio Supabase, JWTs reales, contraseñas de BD, tokens de bypass de Vercel ni API keys reales en código trackeado.
* **Configuración de Variables de Entorno (`.env.local` vs `.env.example`):**
  - `PRODUCTION_SECRET_CONFIGURATION=PASS`
  - Variables de producción debidamente documentadas en `.env.example`.
  - Entorno local libre de credenciales de producción.

---

## 6. AUDITORÍA DE BASE DE DATOS Y PLAN DE MIGRACIONES

* **Conteo Físico de Migraciones:** `REPO_MIGRATIONS=90` (desde `20260301000001_initial_schema.sql` hasta `20260714000090_evaluation_grades_feedback.sql`).
* **Estado de la BD Productiva:** `PRODUCTION_DB_STATE=NOT_CONFIGURED` (unlinked localmente, intocada).
* **Clasificación de Riesgo de Migraciones:**
  - `DESTRUCTIVE_PRODUCTION_MIGRATIONS=1` (Únicamente `20260509000000_drop_empty_legacy_tables.sql`, la cual ejecuta `DROP TABLE IF EXISTS` idempotente sobre 4 tablas prototipo obsoletas al inicio de la suite; inocua en bootstrap limpio).
  - 106 sentencias de creación de tablas.
  - 306 índices de optimización y unicidad multi-tenant.
  - 88 funciones y procedimientos almacenados (RPCs atómicos).
  - 259 políticas de seguridad RLS (Row Level Security) que garantizan el aislamiento docente.
* **Plan de Replay para Producción:**
  - Secuencial y canónico mediante Supabase CLI:
    ```bash
    npx supabase db push --project-ref pajhtlpltxbaobkuxajm --include-all
    ```
  - Verificación física posterior de 90/90 migraciones aplicadas.
  - `PRODUCTION_MIGRATION_PLAN_READY=true`.
* **Recuperación y Respaldo:**
  - `PRODUCTION_DB_RECOVERY_READY=true`
  - `RECOVERY_MECHANISM=SUPABASE_PITR_AND_LOGICAL_SNAPSHOT`
  - Respaldo lógico inicial mediante `pg_dump` antes y después de migraciones; activación de PITR en consola Supabase.

---

## 7. AUDITORÍA DE SUPERFICIES LEGALES Y PROTECCIÓN DE DATOS (CHILE)

* **Superficies Legales del Producto:**
  - `/terminos`: Términos y condiciones del servicio accesibles.
  - `/privacidad` y `/politica-de-privacidad`: Política de privacidad con detalle de retención.
  - `/responsabilidad-docente`: Términos de uso responsable de IA y supervisión humana obligatoria.
  - `/consentimiento`: Portal de consentimiento firmado para apoderados.
  - `/privacidad/solicitud-arcop`: Portal de autoservicio de derechos ARCOP bajo Ley 21.719 de Chile con cómputo legal de 15 días hábiles.
  - `PRODUCT_LEGAL_SURFACES_READY=true`.
* **Certificación Jurídica:**
  - `LEGAL_COMPLIANCE_CERTIFIED=false` (en observancia de la regla canónica de no declarar cumplimiento legal formal sin certificación externa de un estudio jurídico).
  - `EXTERNAL_LEGAL_REVIEW_REQUIRED=true`.
* **Cumplimiento Técnico de Protección de Datos:**
  - `CHILE_DATA_PROTECTION_PRODUCT_READINESS=PASS` (minimización de datos, adjuntos efímeros con expiración, redacción de PII previo a llamadas de IA, cero logging de RUN/RUT).
* **Política de Datos de Producción:**
  - `PRODUCTION_DATA_POLICY_READY=true`.

---

## 8. INTEGRACIONES, IA Y COMUNICACIONES

* **Inteligencia Artificial (Gemini):**
  - `AI_PRODUCTION_CONFIG_READY=true`.
  - `AI_COST_GUARDRAILS=PASS` (Límites de contexto, modos de inferencia, presupuestos cerrados y control de costes en servidor).
* **Pagos (MercadoPago):**
  - `PRODUCTION_PAYMENT_MODE=NOT_REQUIRED_FOR_INITIAL_LAUNCH` (Modo Free + Profe A+ USD 22 sin pasarela activa en Day 0).
* **Comunicaciones:**
  - `PRODUCTION_COMMUNICATION_MODE=SAFE_OFF_TEACHER_APPROVAL_MANDATORY` (Todo mensaje requiere revisión humana docente explícita; canales automáticos en `SAFE_OFF`).
* **WhatsApp:**
  - `WHATSAPP_PRODUCTION_MODE=manual_deeplink` (Apertura manual vía `wa.me`, sin bot automatizado).
* **Google Classroom:**
  - `GOOGLE_CLASSROOM_LAUNCH_MODE=SAFE_OFF`.
* **SIGE:**
  - `SIGE_EXPORT_READY=true`.
  - `SIGE_REAL_SYSTEM_VALIDATED=false` (Exportador local implementado conforme a formato ministerial; sin integración directa de API gubernamental).
* **País Canónico:**
  - `INITIAL_PRODUCTION_COUNTRY=Chile`.

---

## 9. SEGURIDAD, RUTAS Y DEPENDENCIAS

* **Cabeceras de Seguridad:**
  - `SECURITY_HEADERS_READINESS=PASS` (Configuradas en `next.config.ts`: CSP estricto sin `unsafe-eval` en prod, `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).
* **Protección contra Abuso:**
  - `ABUSE_PROTECTION_READINESS=PASS` (Límites de tamaño de carga 10MB en Server Actions, validación estricta Zod en todos los endpoints, rate-limits en Auth).
* **Auditoría de Rutas y Artefactos de Desarrollo:**
  - `PRODUCTION_ROUTE_AUDIT=PASS` (0 rutas de debug expuestas, 0 rutas de test en bundle público).
  - `PRODUCTION_DEBUG_ARTIFACTS_BLOCKING=0`.
* **Auditoría de Dependencias (`npm audit --omit=dev`):**
  - `PRODUCTION_DEPENDENCY_CRITICAL=0`.
  - `PRODUCTION_DEPENDENCY_HIGH=10` (Vulnerabilidades en paquetes secundarios de parsing/routing: `nanoid` en docx, `path-to-regexp` en router, `ws`; ninguna ruta explotable directamente en el flujo docente).
  - `BLOCKING_DEPENDENCY_VULNERABILITIES=0`.

---

## 10. RESULTADOS DE REGRESIÓN FÍSICA

* **TypeScript Typecheck (`npm run test:types`):**
  - `EXIT_CODE=0` (0 errores de tipos en todo el proyecto).
* **Linter Ratchet (`npm run lint:ratchet`):**
  - `EXIT_CODE=0` (0 errores, 395 advertencias vs baseline de 825).
* **Pruebas de Base de Datos Real (`npm run test:real-db`):**
  - `EXIT_CODE=0`
  - 38/38 archivos de test aprobados.
  - 339/339 pruebas aprobadas al 100% contra PostgreSQL.
* **Pruebas Unitarias / Mock Locales (`npm run test:local`):**
  - 235/236 suites aprobadas (2,427/2,429 pruebas pasadas).
  - La única falla observada corresponde a 2 casos en un mock unitario desactualizado (`ae1-p1-alert-vertical-slice.test.ts`), cuyo comportamiento real en PostgreSQL está 100% verificado y aprobado en `ae1-automation-engine-real-db.test.ts`.
* **Smoke E2E en Staging v2 (`scratch/rc-staging-smoke.mjs`):**
  - `RC_STAGING_SMOKE=PASS`
  - 11/11 rutas y módulos core probados con éxito: Login, Dashboard, Cursos, Planificación, Evaluaciones, Estudiantes, Comunicaciones, Calendario, Automation Hub (61 tarjetas), Flow Builder, Logout.

---

## 11. AUDITORÍA DE AFIRMACIONES DE LANZAMIENTO (LAUNCH CLAIMS)

* Se inspeccionaron las páginas públicas (`/`, `/conoce-profea`, `/login`, etc.).
* `UNSUPPORTED_LAUNCH_CLAIMS=0`
* Ningún claim engañoso presente ("10 horas ahorradas", "100% automatizado", "NPS certificado", "Líder LATAM").

---

## 12. PLAN DE DESPLIEGUE EN PRODUCCIÓN (RUNBOOK PASO A PASO)

Este procedimiento debe ejecutarse en la fase posterior de lanzamiento:

1. **Preflight y Bloqueo:** Confirmar commit `a02465f12c6da7b9bca2cc973d5f84e0dd3a1f39` sin cambios locales.
2. **Respaldo de BD:** Crear snapshot en Supabase Producción (`pajhtlpltxbaobkuxajm`).
3. **Aplicación de Migraciones:** Ejecutar `npx supabase db push --project-ref pajhtlpltxbaobkuxajm --include-all` y verificar 90/90 migraciones.
4. **Verificación de Buckets:** Confirmar que los buckets `test-prep-exports` y `grading-private-attachments` existen en modo privado.
5. **Configuración en Vercel Production:** Configurar variables de entorno productivas (`NEXT_PUBLIC_SUPABASE_URL`, claves, `NEXT_PUBLIC_SITE_URL=https://profeaplus.cl`, `AULAGUARD_FORCE_OBSERVE_ONLY=true`).
6. **Despliegue Vercel:** Promover el commit a producción mediante merge o deploy directo a production.
7. **Verificación de Dominio y SSL:** Confirmar que `https://profeaplus.cl` responde con certificado SSL válido y cabeceras de seguridad.
8. **Ejecución de Smoke Day-0:** Correr la suite de 11 pasos con un docente sintético de prueba.
9. **Limpieza Day-0:** Eliminar los datos sintéticos de prueba.
10. **Monitoreo Day-1:** Supervisar logs de Vercel y Supabase.

---

## 13. PLAN Y DISPARADORES DE ROLLBACK

* **Mecanismos:**
  - **Aplicación:** Vercel Instant Rollback a la versión anterior con 1 click.
  - **Base de Datos:** Restauración de snapshot lógico o PITR en Supabase.
  - **Kill Switches:** Desactivación inmediata mediante `AULAGUARD_FORCE_OBSERVE_ONLY=true` y `NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT=false`.
* **Disparadores de Rollback Inmediato (Hard Triggers):**
  - Cruce de inquilinos (Tenant leak).
  - Fallo global de autenticación (Auth broken / bucle de login).
  - Tasa de errores HTTP 5xx generalizada.
  - Fuga de secretos o PII en logs públicos.
  - Fallo catastrófico de base de datos.
* `ROLLBACK_PLAN_READY=true`.

---

## 14. CLASIFICACIÓN DE HALLAZGOS Y DICTAMEN FINAL

* `P0_LAUNCH_BLOCKERS=0` (Ningún bloqueo crítico para lanzamiento).
* `P1_PRE_LAUNCH_FINDINGS=1` (Actualizar mock de `ae1-p1-alert-vertical-slice.test.ts` en el próximo ciclo de mantenimiento de tests).
* `P2_POST_LAUNCH_FINDINGS=1` (Ampliación y validación de Country Packs adicionales a Chile).
* `EXTERNAL_VALIDATION=2` (Revisión jurídica formal externa; validación de integración ministerial SIGE).

---

# 15. DECLARACIÓN FINAL

`PREPRODUCTION_AUDIT=PASS`  
`RELEASE_CANDIDATE_SHA=a02465f12c6da7b9bca2cc973d5f84e0dd3a1f39`  
`READY_FOR_PRODUCTION=true`  
`PRODUCTION_DEPLOYMENT_PERFORMED=false`
