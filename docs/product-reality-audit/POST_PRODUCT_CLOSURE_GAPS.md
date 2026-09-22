# PROFE A+ — Inventario Remanente de Brechas (Post-Product Closure Gaps)

**Modo de Auditoría**: `GLOBAL_PRODUCT_CLOSURE_RECERTIFICATION`  
**Fecha de Emisión**: 2026-09-21  
**Alcance**: Gaps remanentes tras el cierre físico exitoso de los 4 P0 (`P0-03`, `P0-01`, `P0-02`, `P0-04`).  
**Regla de Gobernanza**: `AUDITORÍA Y DOCUMENTACIÓN EXCLUSIVA — NO DESARROLLO NI PUSH`

---

## 1. NEXT P1 — Brechas que Elevan Inmediatamente el Valor Docente Real

Estas brechas representan el siguiente salto de producto para consolidar la retención y reducir el trabajo manual del docente, sin requerir infraestructura externa de gran escala:

| GAP_ID | CAPABILITY | ESTADO ACTUAL | IMPACTO DOCENTE | COMPLEJIDAD |
| :--- | :--- | :--- | :--- | :---: |
| **GAP-P1-01** | **Importación Masiva (General)** | **COMPLETE_TEACHER** (P1-01A y P1-01B `E2E_USER_READY`; P1-01C `OPTIONAL_NOT_BLOCKING`). | **CRÍTICO**: Nómina y notas automatizadas. | Media |
| ↳ **GAP-P1-01A** | **Bulk Student CSV Import** | **E2E_USER_READY** (Cerrado y certificado en navegador real; importación CSV RFC 4180 con autodetección, preview, selección, cuota fail-closed y commit atómico). | Elimina digitación manual de alumnos en cursos. | Media |
| ↳ **GAP-P1-01B** | **Bulk Grade CSV Import** | **E2E_USER_READY** (Cerrado y certificado en DB real y navegador Playwright; RPC atómica PostgreSQL `import_evaluation_grades_bulk` en `SECURITY INVOKER`, escala 1.0–7.0 con normalización de comas/decimales, conceptos MB/B/S/I/Aprobado/Reprobado, Ausente, matching híbrido ID/nombre fail-closed, bloqueo de duplicados y advertencia de sobrescritura con rastreo `metadata.previous_import`). | Permite cargar planillas de notas a evaluaciones. | Media |
| ↳ **GAP-P1-01C** | **Soporte Nativo .xlsx (Excel)** | **OPTIONAL_NOT_BLOCKING** (Sin dependencia xlsx por política de superficie de ataque; conveniencia soportada vía exportación CSV desde Excel/Google Sheets). | Conveniencia de carga directa de archivos binarios Excel. | Media |
| **GAP-P1-02** | **Visualización de Cobertura Curricular** | **E2E_USER_READY** (Cerrado y certificado: widget interactivo de cobertura curricular en dashboard docente con barra de progreso, desglose de OAs cubiertos/pendientes y desglose por unidad). | Docente tiene barra de progreso anual de los OAs cubiertos. | Media |
| **GAP-P1-03** | **Portafolios de Alumnos (Evidence Center)** | **E2E_USER_READY** (Cerrado y certificado: ruta `/app/portafolios` completa con filtros por curso/alumno, métricas de rendimiento, portafolio consolidado y exportación segura). | La historia pedagógica del alumno consolidada. | Media |
| **GAP-P1-04** | **Despacho Proactivo del Resumen Semanal** | **E2E_USER_READY** (Cerrado y certificado: motor de despacho proactivo, preview y envío según preferencias docentes con trazabilidad). | Recordatorio proactivo y resumen semanal disponible. | Baja |
| **GAP-P1-05** | **Panel Institucional Básico (Control Tower)** | **DEFERRED_UNTIL_INSTITUTIONAL_B2B_DEMAND** (Decisión explícita del owner: arquitectura multi-docente UTP/Directores diferida hasta demanda B2B real; `P1_05_BLOCKS_TEACHER_PRODUCT_COMPLETENESS=false`). | Supervisión institucional para directores / UTP. | Alta |
| **GAP-P1-06** | **Captura Web de Consentimiento Familiar** | **E2E_USER_READY** (Cerrado y certificado: ruta tokenizada `/consentimiento/[token]`, auditoría RLS, registro de IP/User-Agent bajo Ley 21.719). | Enlace público tokenizado para autorización directa. | Media |

> **Estado Canónico P1**: `P1_TEACHER_PRODUCT_COMPLETENESS=COMPLETE` (Todos los requisitos P1 in-scope del producto docente individual están 100% cerrados y certificados; P1-05 diferido formalmente por decisión del owner).

---

## 2. P2 — Expansión, Conveniencia y Ecosistema

Mejoras de integración secundaria y adaptación geográfica para fases posteriores:

| GAP_ID | CAPABILITY | ESTADO ACTUAL | DESCRIPCIÓN |
| :--- | :--- | :--- | :--- |
| **GAP-P2-01** | **Integración Google Classroom** | **E2E_SAFE_OFF_READY** (Backend Runtime Ready; panel UI en `/app/configuracion/integraciones` con sandbox simulator de cursos y nóminas de alumnos; `LIVE_GOOGLE_OAUTH_VALIDATED=false`, requiere credenciales de Google Console para live). | Sincronización e importación de cursos y tareas con Google Classroom. |
| **GAP-P2-02** | **Exportador Oficial SIGE (Chile)** | **E2E_USER_READY** (Cerrado y certificado en DB real y Playwright; exportación CSV oficial con RUN, DV separado, escala 1.0–7.0, delimitador punto y coma y UTF-8 BOM; `SIGE_EXTERNAL_VALIDATION_REQUIRED=true`). | Descarga directa de calificaciones y asistencia en formato compatible con carga masiva MINEDUC. |
| **GAP-P2-03** | **Selector Dinámico de Country Pack** | **E2E_USER_READY** (Cerrado y certificado en DB real y Playwright; selector interactivo `/app/configuracion/pais`; Chile en `GA`, México en `BETA`, Colombia/Perú/Argentina en `ALPHA`; `CROSS_COUNTRY_OVERCLAIM=false`). | Selector de país docente que adapta dinámicamente terminología, escalas y ciclos educativos. |
| **GAP-P2-04** | **Calendario Escolar Unificado** | **E2E_USER_READY** (Cerrado y certificado en DB real y Playwright; vista mensual `/app/calendario` con consolidación multi-dominio de pruebas, tareas y planificaciones, y exportación estándar `.ics` RFC 5545). | Componente mensual interactivo con fechas de pruebas, planificaciones y exportación universal iCalendar. |
| **GAP-P2-05** | **Autoservicio de Derechos ARCOP Web** | **E2E_USER_READY** (Cerrado y certificado en DB real y Playwright; página `/privacidad/solicitud-arcop` con token SHA-256 de 256 bits, cálculo de SLA 15 días hábiles y consulta PII-safe; `FULL_LEGAL_COMPLIANCE_CLAIM=false`). | Portal público tokenizado para recepción y seguimiento de derechos ARCOP bajo Ley 21.719. |

> **Estado Canónico P2**: `P2_TECHNICAL_IN_SCOPE_COMPLETENESS=COMPLETE` (Las 5 capacidades docentes P2 in-scope del producto docente individual están físicamente implementadas, integradas y certificadas con gates de DB real y Playwright).

---

## 3. EXTENSIONES — Reconciliación de Alcance Canónico (Decisión del Owner 2026-09-21)

Por decisión explícita y formal del owner (2026-09-21), **PROFE A+ es, por ahora, un producto 100% orientado a DOCENTES**.  
Los módulos previamente catalogados como Future-Ready han sido reconciliados bajo la jerarquía canónica de gobernanza:

| GAP_ID | DOMINIO | CLASIFICACIÓN CANÓNICA VIGENTE | ALCANCE Y RESOLUCIÓN OFICIAL |
| :--- | :--- | :--- | :--- |
| **GAP-FUT-01** | **Student Mode** | `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` | Excluido formalmente del alcance. No habrá portal, login ni autogestión de alumnos. El estudiante permanece como entidad de datos pedagógicos administrada por el docente. |
| **GAP-FUT-02** | **Family Mode** | `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` | Excluido formalmente del alcance. No habrá portal ni login de apoderados. Las herramientas docentes de comunicación familiar (WhatsApp deep-link, redacción asistida, consentimiento) permanecen in scope bajo control docente. |
| **GAP-FUT-03** | **Marketplace Docente** | `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` | Excluido formalmente del alcance. No habrá compra/venta, comisiones ni catálogo comercial entre usuarios. |
| **GAP-FUT-04** | **Partner API** | `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` | Excluido formalmente del alcance para el producto actual. No habrá API pública general `/api/v1/...` ni API keys comerciales. Integraciones directas docentes (Classroom, Drive, Teams, Moodle) continúan permitidas. |
| **GAP-FUT-05** | **Enterprise Identity** | `DEFERRED_UNTIL_ENTERPRISE_DEMAND` | Diferido hasta demanda comercial real (colegio grande o sostenedor que exija SAML/Entra ID). No es requisito para considerar PROFE A+ completo como producto docente. |

> **Regla de Completitud**: Ninguna de estas 5 extensiones constituye gap, deuda técnica ni impedimento para `PRODUCT_COMPLETE=true` o `MASTER_COMPLETE=true`. El denominador de completitud se limita estrictamente a las capacidades del producto docente.

---

## 4. MARKET — Supuestos Comerciales Sujetos a Validación de Campo

Aspectos críticos de negocio que **no pueden resolverse con código ni tests unitarios**, requiriendo usuarios reales en producción:

1. **Willingness to Pay ($22 USD/mes B2C)**: Validación empírica de si el docente individual absorberá el costo de suscripción de su bolsillo o si la venta debe transicionar a financiamiento institucional B2B.
2. **Ahorro Efectivo de 10 Horas Semanales**: Estudio de campo para medir si la automatización de borradores y rúbricas reduce efectivamente la sobrecarga laboral docente.
3. **Retención en Períodos Vacacionales**: Tasa de churn en meses sin clases (enero, febrero, julio en Chile); evaluar estacionalidad o congelamiento de suscripciones.
4. **Viabilidad del Modelo Institucional B2B**: Disposición de sostenedores y municipalidades para comprar licencias masivas.
5. **Net Promoter Score (> 60 NPS)**: Medición de satisfacción y propensión a recomendar la herramienta entre pares.
