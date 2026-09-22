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
| **GAP-P1-01** | **Importación Masiva (General)** | **PARTIAL** (P1-01A y P1-01B completados; P1-01C pendiente). | **CRÍTICO**: Nómina y notas automatizadas. | Media |
| ↳ **GAP-P1-01A** | **Bulk Student CSV Import** | **E2E_USER_READY** (Cerrado y certificado en navegador real; importación CSV RFC 4180 con autodetección, preview, selección, cuota fail-closed y commit atómico). | Elimina digitación manual de alumnos en cursos. | Media |
| ↳ **GAP-P1-01B** | **Bulk Grade CSV Import** | **E2E_USER_READY** (Cerrado y certificado en DB real y navegador Playwright; RPC atómica PostgreSQL `import_evaluation_grades_bulk` en `SECURITY INVOKER`, escala 1.0–7.0 con normalización de comas/decimales, conceptos MB/B/S/I/Aprobado/Reprobado, Ausente, matching híbrido ID/nombre fail-closed, bloqueo de duplicados y advertencia de sobrescritura con rastreo `metadata.previous_import`). | Permite cargar planillas de notas a evaluaciones. | Media |
| ↳ **GAP-P1-01C** | **Soporte Nativo .xlsx (Excel)** | **NOT_IMPLEMENTED** (Sin dependencia xlsx por política de superficie de ataque; conveniencia soportada vía exportación CSV desde Excel/Google Sheets). | Conveniencia de carga directa de archivos binarios Excel. | Media |
| **GAP-P1-02** | **Visualización de Cobertura Curricular** | Algoritmo `calculateCurriculumCoverage` existe en backend sin widget en UI. | Docente y UTP no tienen barra de progreso anual de los OAs cubiertos. | Media |
| **GAP-P1-03** | **Portafolios de Alumnos (Evidence Center)** | `evidence-center-service.ts` compila evidencias en tests pero no existe ruta `/app/portafolios`. | La historia pedagógica del alumno queda fragmentada entre evaluaciones separadas. | Media |
| **GAP-P1-04** | **Despacho Proactivo del Resumen Semanal** | El docente debe entrar manualmente a `/app/resumen-semanal` y pulsar "Generar". No se considera E2E solo por existir on-demand. | Docentes olvidan consultar el resumen; un recordatorio programado crearía hábito de uso. | Baja |
| **GAP-P1-05** | **Panel Institucional Básico (Control Tower)** | Métricas institucionales existen en código pero solo se expone `/app/admin` técnico. | Impide presentar la plataforma a directores de colegios o jefes de UTP para venta B2B. | Alta |
| **GAP-P1-06** | **Captura Web de Consentimiento Familiar** | Consentimiento se valida y persiste en base de datos, pero el docente debe registrarlo manualmente. | Un enlace público tokenizado `/consentimiento/[token]` permitiría al apoderado autorizar de forma directa. | Media |

---

## 2. P2 — Expansión, Conveniencia y Ecosistema

Mejoras de integración secundaria y adaptación geográfica para fases posteriores:

| GAP_ID | CAPABILITY | ESTADO ACTUAL | DESCRIPCIÓN |
| :--- | :--- | :--- | :--- |
| **GAP-P2-01** | **Integración Google Classroom** | Tipada en contratos sin cliente OAuth. | Sincronización bidireccional de nóminas y tareas con Google for Education. |
| **GAP-P2-02** | **Exportador Oficial SIGE (Chile)** | Formatos internos propios sin plantilla ministerial. | Descarga directa de calificaciones en el formato de carga oficial del MINEDUC. |
| **GAP-P2-03** | **Selector Dinámico de Country Pack** | `country-pack-service.ts` listo para PE, MX, CO; UI fija en CL. | Selector de país en perfil que adapte terminología, ciclos y escalas (0-20 vs 1-7). |
| **GAP-P2-04** | **Calendario Escolar Unificado** | Fechas viven en tablas relacionales sin vista de calendario. | Componente mensual interactivo con fechas de pruebas, planificaciones y entregas. |
| **GAP-P2-05** | **Autoservicio de Derechos ARCOP Web** | Manejador legal listo; falta formulario público en footer. | Página `/privacidad/solicitud-arcop` para cumplimiento de Ley 21.719. |

---

## 3. FUTURE — Portales de Terceros y Ecosistema Extendido

Módulos Future-Ready con interfaces y contratos de tipos protegidos (`CONTRACT_ONLY`), diseñados para escalar cuando la base docente esté consolidada:

| GAP_ID | DOMINIO | CONTRATO VIGENTE | ALCANCE FUTURO |
| :--- | :--- | :--- | :--- |
| **GAP-FUT-01** | **Student Mode** | `student-mode-types.ts` | Portal para que los alumnos rindan pruebas en línea, vean rúbricas y reciban refuerzo. |
| **GAP-FUT-02** | **Family Mode** | `family-mode-types.ts` | Portal para que apoderados firmen comunicaciones y consulten notas en tiempo real. |
| **GAP-FUT-03** | **Marketplace Docente** | `marketplace-types.ts` | Catálogo de intercambio y monetización de unidades didácticas entre profesores. |
| **GAP-FUT-04** | **Partner API** | `partner-api-types.ts` | API pública tokenizada para integración con plataformas EdTech de colegios. |
| **GAP-FUT-05** | **Enterprise SSO / SAML** | `enterprise-identity-types.ts` | Inicio de sesión único federado para redes de colegios vía Google Workspace y Azure AD. |

---

## 4. MARKET — Supuestos Comerciales Sujetos a Validación de Campo

Aspectos críticos de negocio que **no pueden resolverse con código ni tests unitarios**, requiriendo usuarios reales en producción:

1. **Willingness to Pay ($22 USD/mes B2C)**: Validación empírica de si el docente individual absorberá el costo de suscripción de su bolsillo o si la venta debe transicionar a financiamiento institucional B2B.
2. **Ahorro Efectivo de 10 Horas Semanales**: Estudio de campo para medir si la automatización de borradores y rúbricas reduce efectivamente la sobrecarga laboral docente.
3. **Retención en Períodos Vacacionales**: Tasa de churn en meses sin clases (enero, febrero, julio en Chile); evaluar estacionalidad o congelamiento de suscripciones.
4. **Viabilidad del Modelo Institucional B2B**: Disposición de sostenedores y municipalidades para comprar licencias masivas.
5. **Net Promoter Score (> 60 NPS)**: Medición de satisfacción y propensión a recomendar la herramienta entre pares.
