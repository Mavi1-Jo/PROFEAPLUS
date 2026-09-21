# PROFE A+ — Recertificación Global Final de Realidad del Producto
## Global Product Closure Recertification Report

**Modo de Auditoría**: `GLOBAL_PRODUCT_CLOSURE_RECERTIFICATION`  
**Fecha de Recertificación**: 2026-09-21  
**Línea Base Histórica**: Prompt Maestro v18 / Pre-Product Closure (`c70f05f`)  
**Head Auditado**: `50e688f` (Post P0-03, P0-01, P0-02, P0-04)  
**Veredicto General**: `PRODUCT_CLOSURE_RECERTIFICATION=PASS`  
**Estado de Despliegue**: `PUSH_PERFORMED=false` (Estricta retención local)

---

## 1. Las 10 Respuestas Canónicas de Producto

### 1. ¿Qué puede hacer un docente hoy end-to-end?
Un docente puede registrarse, ingresar a la plataforma y ejecutar en un navegador real las siguientes operaciones de punta a punta, con persistencia real bajo RLS en PostgreSQL, sin errores y con validación de tests oficiales:
- **Gestión Escolar Completa**: Crear cursos, administrar nóminas de alumnos, perfiles y datos de contacto de apoderados (`/app/cursos`, `/app/estudiantes`).
- **Planificación Curricular con OAs Oficiales**: Diseñar un plan mensual seleccionando Objetivos de Aprendizaje canónicos del MINEDUC con procedencia traceable `[OA XX | MINEDUC CL 2018]` o ingresando OAs libres; generar el mapa mensual de 4 a 5 semanas con IA, revisar y aprobar los materiales semanales generados (`/app/planificacion-mensual`).
- **Preparación y Exportación de Pruebas**: Crear evaluaciones a partir de OAs o unidades curriculares, generar reactivos balanceados con pauta de corrección, exportar en formatos oficiales DOCX y PDF listos para imprimir, o generar enlaces web públicos seguros para lectura estudiantil (`/app/preparacion-pruebas`, `/compartir/material/[token]`).
- **Rúbricas Analíticas y Banco de Preguntas**: Diseñar y persistir rúbricas analíticas estructuradas por niveles de desempeño y reutilizar reactivos categorizados (`/app/evaluaciones/rubricas`, `/app/banco-preguntas`).
- **Corrección Asistida y Libro de Notas**: Ingresar respuestas de evaluaciones, generar borradores de retroalimentación pedagógica, revisar y aprobar obligatoriamente la retroalimentación cualitativa (HITL) y registrar calificaciones automáticamente en el Libro de Notas (`/app/evaluar`, `/app/evaluaciones/resultados`).
- **Escudo de Acompañamiento Escolar y Alerta Temprana**: Evaluar automáticamente rezago combinando notas y asistencias reales; visualizar alertas explicables no estigmatizantes (que exigen al menos 2 factores adversos); generar tareas remediales inmediatas y pasar con un solo clic a redactar un mensaje a la familia (`/app/alertas`, `/app/pendientes`).
- **Comunicaciones Familiares con WhatsApp Deep-Link Seguro**: Redactar comunicaciones adaptadas al estilo personal docente, validar teléfono y consentimiento familiar, visualizar el preview del mensaje y abrir directamente el canal WhatsApp (`wa.me`) con el texto pre-cargado mediante clic explícito del docente (sin auto-send, con fallback de copiado al portapapeles y costo cero de API) (`/app/comunicaciones`).
- **Automation Hub Pedagógico**: Descubrir un catálogo normativo de 29 templates de automatización clasificados por categorías, ejecutar simulaciones seguras sin efectos colaterales (dry-run), activar/pausar las 6 automatizaciones plenamente soportadas en runtime, consultar el historial auditable de ejecuciones y resolver aprobaciones docentes en cola (HITL) (`/app/automatizaciones`).
- **Resumen Semanal e Informes**: Consolidar panoramas narrativos semanales de notas y pendientes, y generar informes pedagógicos estructurados para reuniones (`/app/resumen-semanal`, `/app/informes`).
- **Gobernanza Comercial y Legal**: Gestionar su suscripción fija (Gratis o Profe A+ $22 USD/mes) mediante sandbox de MercadoPago sin créditos ni microcobros visibles, garantizando consentimiento legal previo (`/app/billing`, `/terminos`).

---

### 2. ¿Qué nuevas capacidades se cerraron con Product Closure?
Durante las fases de Product Closure se completaron quirúrgicamente los 4 cuellos de botella (P0) que bloqueaban la propuesta de valor:
1. **P0-03 (WhatsApp Deep-Link Seguro)**: Se transformó el antiguo copiado manual a ciegas en un flujo gobernado: normalización de teléfonos internacionales (E.164), persistencia de contacto familiar en base de datos (`guardian_phone`), guardrail de consentimiento (`guardian_consent_status`), modal de vista previa antes del envío, apertura de deep-link cliente solo tras clic explícito del profesor y fallback robusto al portapapeles.
2. **P0-01 (Curriculum Engine → UI)**: Se conectó el motor de bases curriculares a la interfaz mediante `curriculum-oa-picker.tsx`. El profesor ahora selecciona OAs canónicos del MINEDUC con filtros por asignatura y nivel, visualiza la procedencia formal y cuenta con un fallback transparente de entrada libre para combinaciones no indexadas, con persistencia y recarga íntegras en base de datos.
3. **P0-02 (Early Warning Multi-Factor → `/app/alertas`)**: Se conectó el algoritmo de evaluación multi-factor a la pantalla de alertas del docente. Evalúa concurrentemente calificaciones y registros de asistencia, exige un mínimo de 2 factores adversos coincidentes para gatillar la alerta, aplica degradación conservadora ante fallas de un único factor (impidiendo falsos positivos graves), presenta factores observables sin etiquetas peyorativas y habilita la creación de tareas remediales y el salto directo al Message Wizard con WhatsApp preconfigurado.
4. **P0-04 (Minimal Automation Hub)**: Se transformaron las 29 automatizaciones que existían solo en código en un Hub docente visible en `/app/automatizaciones`. Ofrece catálogo navegable con categorización clara, configuración guiada, simulación determinista segura (dry-run sin efectos colaterales), ciclo de vida activar/pausar con persistencia relacional, protección fail-closed para 23 plantillas en desarrollo, registro auditable de ejecuciones bajo RLS y panel de revisión y aprobación humana (HITL).

---

### 3. ¿Qué backend sigue oculto?
Existen módulos de alta complejidad técnica que operan exclusivamente en código o mediante tests automatizados, sin pantalla propia en la interfaz de usuario:
- **Orquestación Asíncrona de Flujos (Outbox Processor)**: Mecanismo de despacho de eventos y retries en segundo plano (`outbox-processor.ts`), que actualmente corre en tests o bajo demanda síncrona sin un daemon permanente en producción.
- **Registro Formal de Capacidades (Capability Registry)**: 851 líneas de especificación formal de permisos y riesgos (`capability-registry.ts`) que gobiernan internamente el motor pero no se exponen como catálogo interactivo.
- **Evidence Center (Agregador Longitudinal)**: `evidence-center-service.ts` agrupa evidencias y genera vistas diferenciadas para directivos vs apoderados, pero carece de ruta `/app/portafolios`.
- **Impact Engine (KPIs y ROI)**: Motor de cálculo de 12 KPIs escolares y horas docentes ahorradas bajo la regla de cero horas inventadas (`impact-engine-service.ts`), sin dashboard expuesto al profesor.
- **Control Tower Institucional**: Lógica de métricas globales para directores de colegio y sostenedores (`control-tower-service.ts`), accesible solo a nivel de scripts/tests técnicos.
- **Chile Law 21.719 (ARCOP & Brechas 72h)**: Gestor de solicitudes legales de protección de datos con SLA de 15 días y clasificador de severidad de incidentes, sin formulario de autoservicio web para titulares.
- **Country Pack Regional**: Motor de localización para Chile, Perú, México y Colombia (`country-pack-service.ts`), operando de forma interna mientras la UI permanece predeterminada en Chile.

---

### 4. ¿Qué sigue parcial?
Pantallas y flujos visibles que aún tienen eslabones pendientes para una experiencia 100% fluida:
- **Alineación Curricular en Evaluaciones (REQ-057)**: En el editor de pruebas existe un campo de texto para el OA, pero aún no integra el nuevo componente desplegable `curriculum-oa-picker.tsx` como en planificación.
- **Comunicación Masiva Segmentada (REQ-031)**: El wizard de mensajes permite filtrar por curso pero redacta un único mensaje genérico; no realiza combinación personalizada de correspondencia ni despachos en lote.
- **Convivencia Escolar y Derivación (REQ-034)**: Existe la opción de redactar observaciones de conducta, pero no hay un flujo estructurado de derivación a Dupla Psicosocial u Orientación.
- **Reunión de Apoderados (REQ-036)**: Redacta citaciones a reuniones, pero no gestiona confirmaciones de asistencia ni actas de acuerdos estructuradas.

---

### 5. ¿Qué no existe materialmente?
Promesas conceptuales o elementos descritos en fuentes iniciales que no existen en código ni en la plataforma:
- **Constructor Visual de Flujos tipo Canvas**: No existe un editor interactivo drag-and-drop con nodos gráficos para enlazar cajas (deliberadamente descartado para evitar fragilidad en favor del Automation Hub).
- **Integraciones con Big Tech**:
  - Google Classroom (sin sincronización de tareas, notas ni nóminas vía Google API).
  - Google Drive (sin importador/exportador directo en la nube docente).
  - Microsoft Teams (sin bot escolar ni canales de tareas).
- **Integraciones Ministeriales y de Mercado (SIS/LMS)**:
  - SIGE MINEDUC (Chile) (sin sincronización bidireccional ni exportador en formato exacto ministerial).
  - Canvas LMS, Moodle, Webclass, Syscol (sin conectores LTI ni APIs de sincronización).
- **Despacho Masivo Automatizado por API Externa**: No hay integración contratada con Meta Cloud API para enviar mensajes por WhatsApp en segundo plano sin intervención humana.
- **Sincronización de Calendarios**: Sin integración bidireccional con Google Calendar ni Outlook.

---

### 6. ¿Qué sigue Future-Ready?
Módulos con especificaciones de tipos e interfaces completas en TypeScript, protegidos por contratos pero sin base de datos ni lógica runtime construida:
- **Student Mode**: Portal y aplicación de alumnos para responder pruebas y visualizar retroalimentación (`student-mode-types.ts`).
- **Family Mode**: Portal para que los apoderados firmen comunicaciones y monitoreen calificaciones en tiempo real (`family-mode-types.ts`).
- **Marketplace Docente**: Red transaccional para comercializar e intercambiar unidades didácticas entre profesores (`marketplace-types.ts`).
- **Partner API**: Endpoints y webhooks para que sistemas EdTech de terceros consuman servicios de Profe A+ (`partner-api-types.ts`).
- **Enterprise Identity**: Módulo de autenticación federada SAML 2.0 / SSO institucional para redes escolares (`enterprise-identity-types.ts`).

---

### 7. ¿Qué falencias estratégicas mejoraron?
De las 18 falencias originales, se lograron avances estructurales significativos:
- **Fricción de Contacto Familiar**: Mitigada mediante el WhatsApp Deep-Link seguro y sin costo de intermediación.
- **Alineación Pedagógica Oficial**: Mitigada con la integración transparente del catálogo de OAs MINEDUC en el wizard de planificación.
- **Estigmatización y Falsas Alarmas**: Mitigada con la evaluación multi-factor conservadora que exige al menos 2 fuentes coincidentes.
- **Automatización Inaccesible**: Mitigada con la entrega del Automation Hub con catálogo de 29 templates y ejecución controlada de los 6 flujos soportados.
- **Soberanía y Costos de IA**: Mitigada técnicamente con el desacoplamiento multi-modelo de AIOrch y el control estricto de presupuesto server-side.
- **Privacidad y RLS**: Resuelta de forma inmutable; 97 de 97 tablas públicas cuentan con Row-Level Security activado y 174 políticas verificadas en PostgreSQL.

---

### 8. ¿Qué sigue dependiendo del mercado y validación de campo?
Factores de negocio que no pueden ser resueltos con tests de código y requieren lanzamiento real:
- **Disposición a Pagar (Willingness to Pay)**: Validar si los docentes pagarán los $22 USD/mes de su bolsillo o si la demanda forzará una transición a ventas colegiales B2B.
- **Comprobación Empírica del Ahorro de 10 Horas**: Medición en campo de la reducción efectiva de horas de planificación y corrección con docentes en ejercicio.
- **Retención y Estacionalidad Docente**: Comportamiento del churn en meses no lectivos (vacaciones de verano e invierno).
- **Adopción Orgánica**: Viabilidad del boca a boca docente como canal principal de crecimiento frente a la inversión en marketing pagado.

---

### 9. ¿Los 4 P0 están realmente cerrados?
**SÍ, LOS 4 P0 ESTÁN RIGUROSAMENTE CERRADOS Y RECERTIFICADOS FÍSICAMENTE**:
- **P0-03 (WhatsApp Deep-Link)**: `CLOSED` — Validado con 7/7 tests Playwright en navegador real y suites de integración.
- **P0-01 (Curriculum Engine UI)**: `CLOSED` — Validado con 4/4 tests Playwright en navegador real y persistencia en DB.
- **P0-02 (Early Warning Multi-Factor)**: `CLOSED` — Validado con 6/6 tests Playwright en navegador real y pruebas PostgreSQL.
- **P0-04 (Automation Hub)**: `CLOSED` — Validado con 8/8 tests Playwright en navegador real y 31 tests exhaustivos de integración real-db para los 6 templates ejecutables y las 23 plantillas protegidas fail-closed.

---

### 10. ¿Cuál debe ser el siguiente objetivo de producto?
El siguiente paso prioritario (denominado **NEXT P1**) no es construir nuevas features fantasiosas ni intentar abarcar portales de estudiantes, sino **eliminar la barrera de fricción inicial de carga de datos para el docente**:
> **Desarrollar la Importación Masiva de Estudiantes y Notas vía Excel/CSV (GAP-P1-01)** y **el Widget Visual de Cobertura Curricular Anual (GAP-P1-02)**.
Esto permitirá a un docente nuevo comenzar a usar Profe A+ en 3 minutos arrastrando la lista oficial de su curso, cerrando la última gran fricción operativa del producto.
