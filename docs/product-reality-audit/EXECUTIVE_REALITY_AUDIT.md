# PROFE A+ — Auditoría Ejecutiva de Realidad del Producto

**Modo**: `READ_ONLY_PRODUCT_REALITY_AUDIT`  
**Fecha**: 2026-09-20  
**Premisa Central**: `PROMPT / SOURCE CLAIM != USER-READY FEATURE` | `ATOM COVERED != END-TO-END FUNCTIONALITY`

---

## 1. Las 10 Respuestas Ejecutivas

### 1. ¿Qué puede hacer HOY un docente end-to-end en PROFE A+?
Un docente puede iniciar sesión y ejecutar de punta a punta las siguientes operaciones con persistencia real bajo RLS y feedback visual en pantalla:
- **Gestión de Cursos y Estudiantes**: Crear cursos, ingresar nóminas de alumnos y consultar perfiles individuales con su historial de notas.
- **Planificación Mensual**: Diseñar un mes de clases en un asistente de 2 pasos, definir objetivos y solicitar a la IA la distribución en 4 o 5 semanas. Luego, revisar y aprobar las semanas generadas, solicitar la generación de materiales didácticos semanales y exportar/aprobar cada recurso.
- **Preparación de Pruebas**: Crear materiales de evaluación a partir de un texto de estudio o de los contenidos de una semana planificada, generar preguntas con pauta, exportarlas en formato real DOCX y PDF, o generar un enlace web público seguro para que los alumnos lo lean.
- **Creación y Gestión de Rúbricas**: Diseñar rúbricas analíticas con criterios y descriptores de desempeño, guardarlas en su biblioteca personal y vincularlas a evaluaciones.
- **Evaluación y Calificación Asistida**: Ingresar respuestas de estudiantes, ejecutar la corrección pedagógica asistida con IA, revisar la retroalimentación cualitativa propuesta antes de persistirla y registrar los puntajes en el libro de notas del curso.
- **Seguimiento y Alertas**: Consultar alertas de atrasos, notas rojas y tareas pendientes, marcar alertas como resueltas o generar a partir de ellas tareas pendientes en su lista de quehaceres.
- **Generación de Resumen Semanal**: Consolidar en un solo clic las notas, alertas y pendientes de la semana en un informe narrativo estructurado.
- **Redacción de Comunicaciones a Apoderados**: Generar borradores de citaciones, felicitaciones o avisos de rendimiento adaptados a su estilo de redacción personal, editarlos, aprobarlos y copiarlos al portapapeles listos para su envío.
- **Informes Pedagógicos**: Generar informes individuales detallados para reuniones de apoderados o UTP mediante un grafo multi-agente de revisión.
- **Documentos Institucionales**: Completar y exportar documentos escolares oficiales basados en marcos normativos (PEI, PME, RICE).
- **Gestión Comercial**: Conocer su plan actual (Gratis o Profe A+ a $22 USD/mes) y simular la activación de suscripción en el entorno sandbox de MercadoPago sin créditos visibles ni microcobros por operación.

---

### 2. ¿Qué existe pero todavía NO puede usar de punta a punta el usuario?
Existen flujos y capacidades que tienen lógica y persistencia avanzada en el backend, pero cuyo eslabón final de cara al usuario está truncado o exige intervención manual externa:
- **Envío Directo de Mensajes por WhatsApp o Email**: El redactor genera un mensaje impecable en `/app/comunicaciones`, pero no existe un botón que dispare una API de WhatsApp o un correo electrónico real. El profesor debe abrir manualmente su WhatsApp Web y pegar el texto.
- **Automatizaciones del Flow Hub (MF01–MF12, RF01–RF14)**: Los 29 flujos automatizados existen como código ejecutable en `flow-template-registry.ts`, pero no hay una interfaz en la aplicación donde el profesor pueda ver qué flujos están encendidos, activarlos con un switch o modificarlos. Cada módulo debe ser operado manualmente paso a paso.
- **Alineación Curricular Estricta**: El motor curricular tiene los OAs oficiales chilenos en código, pero en las pantallas de creación de pruebas y planificaciones el profesor debe ingresar el OA como texto libre en lugar de seleccionarlo de una lista desplegable oficial.
- **Apoyo al Estudiante / Refuerzo**: `/app/reforzamiento` genera sugerencias de actividades remediales para alumnos con bajas notas, pero no hay un mecanismo para que la guía llegue automáticamente al estudiante.
- **Resultados de Evaluaciones**: Permite ver notas ingresadas, pero carece de un importador de planillas Excel, obligando a ingresar notas alumno por alumno si no se corrigió dentro de la app.

---

### 3. ¿Qué es SÓLO backend / runtime en código?
Capacidades implementadas con código TypeScript completo, arquitectura sólida y 100% de tests unitarios pasando, pero **sin ninguna pantalla ni botón en la interfaz de usuario**:
1. **Flow Template Registry y Outbox Processor** (`src/lib/automation/`): Catálogo de 29 plantillas de flujo con risk tiers R0–R3 y procesador de eventos asíncronos.
2. **Capability Registry** (`src/lib/automation/registries/capability-registry.ts`): 851 líneas de especificación formal de todas las operaciones del sistema, permisos y dependencias.
3. **Communication Hub Governance Service** (`src/lib/communications/communication-hub-service.ts`): Validación algorítmica de consentimiento de apoderados, chequeo de horarios de silencio (quiet hours) y límites de fatiga semanal.
4. **Curriculum Engine Runtime Service** (`src/lib/curriculum/curriculum-engine-service.ts`): Algoritmo de cálculo de cobertura curricular anual (`calculateCurriculumCoverage`) y detección de brechas.
5. **Early Warning Multi-Factor Composite Engine** (`src/lib/early-warning/early-warning-service.ts`): Algoritmo que combina calificaciones (`gradebook_entries`), inasistencias a evaluaciones (`evaluation_students`) y tareas pendientes (`teacher_tasks`), exigiendo al menos 2 fuentes coincidentes para evitar estigmatizaciones (conducta no está conectada físicamente).
6. **Evidence Center Runtime Service** (`src/lib/evidence/evidence-center-service.ts`): Agregador de portafolios longitudinales de alumnos con generación de vistas sanitizadas para apoderados vs UTP.
7. **Impact Engine Runtime Service** (`src/lib/impact/impact-engine-service.ts`): Motor de cálculo de 12 KPIs de impacto y horas docentes ahorradas con la restricción de cero horas inventadas.
8. **Control Tower Runtime Service** (`src/lib/control-tower/control-tower-service.ts`): Agregador institucional de métricas de riesgo y salud presupuestaria para directivos de colegios.
9. **Data Lifecycle & Chile Law 21.719 Service** (`src/lib/data-lifecycle/chile-law-21719-service.ts`): Manejador de solicitudes de derechos ARCOP con SLA legal de 15 días y clasificación de brechas de seguridad (72 horas).
10. **Country Pack Service** (`src/lib/country-pack/country-pack-service.ts`): Motor de resolución de terminología y escalas de notas para Chile, Perú, México y Colombia.

---

### 4. ¿Qué ocurre con los módulos previamente catalogados como Future-Ready?
Por decisión explícita y vinculante del owner (2026-09-21), **PROFE A+ es, por ahora, un producto 100% orientado a DOCENTES**. Los 5 contratos modulares tipados en `src/lib/` han sido formalmente reconciliados:
1. **Student Mode** (`src/lib/student-mode/student-mode-types.ts`): `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION`. Excluido formalmente del alcance (no habrá portal ni login para alumnos).
2. **Family Mode** (`src/lib/family-mode/family-mode-types.ts`): `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION`. Excluido formalmente del alcance (las herramientas docentes de comunicación familiar siguen in scope bajo control del profesor).
3. **Marketplace** (`src/lib/marketplace/marketplace-types.ts`): `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION`. Excluido formalmente del alcance (sin transacciones comerciales entre usuarios).
4. **Partner API** (`src/lib/partner-api/partner-api-types.ts`): `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION`. Excluido formalmente del alcance para el producto actual; sin API pública para partners (integraciones directas docentes permitidas).
5. **Enterprise Identity / SSO** (`src/lib/enterprise-identity/enterprise-identity-types.ts`): `DEFERRED_UNTIL_ENTERPRISE_DEMAND`. Diferido hasta requerimiento comercial corporativo explícito.

> **Regla de Completitud**: Ninguno de estos 5 módulos cuenta como deuda técnica ni impide declarar la completitud del producto docente (`PRODUCT_COMPLETE=true`).

---

### 5. ¿Qué NO existe materialmente?
Promesas, ideas o menciones en las láminas de venta o especificaciones iniciales que **no existen en la plataforma** (ni en código funcional ni en la interfaz):
- **Flow Builder Visual Interactivo**: No existe un constructor visual drag-and-drop con lienzo interactivo para que el profesor conecte cajas de eventos, condiciones y salidas.
- **Integraciones con Big Tech**:
  - Google Classroom (sin sincronización de tareas, notas ni OAuth).
  - Google Drive (sin almacenamiento directo en la nube docente).
  - Microsoft Teams (sin bots, canales ni asignación de tareas).
- **Integraciones Ministeriales y de Mercado (SIS/LMS)**:
  - SIGE (Chile) (sin exportador directo ni sincronización ministerial).
  - Canvas / Moodle / Syscol / Webclass (sin conectores LTI ni APIs).
- **Despacho Automatizado por WhatsApp**: No hay conexión con la Meta Cloud API para enviar mensajes automáticos masivos.
- **Sincronización con Calendarios**: Sin integración con Google Calendar ni Outlook Calendar.

---

### 6. ¿Qué falencias estratégicas fueron TÉCNICAMENTE MITIGADAS?
Riesgos estructurales del modelo de negocio que el código ya resuelve de manera robusta:
1. **Dependencia de un único proveedor de IA**: Resuelta mediante el orquestador desacoplado `AIOrch`, que soporta múltiples modelos, enrutamiento por tarea y degradación elegante a borradores locales.
2. **Descontrol de Costos de IA**: Resuelta mediante las políticas de self-budgeting, límites mensuales por plan server-side y el uso de modelos compactos de alta eficiencia (Flash) para tareas recurrentes.
3. **Alucinaciones y Errores Pedagógicos de la IA**: Resuelta mediante la regla arquitectónica de **Control Humano Obligatorio** (Human-in-the-Loop); ningún dato generado por IA se consolida en el libro de notas o se envía sin la aprobación explícita del docente.
4. **Fugas de Privacidad y Contaminación Cruzada**: Resuelta con 97 tablas protegidas por Row-Level Security (RLS) en Postgres, aislamiento estricto por usuario y minimización de datos personales (PII) antes de enviar prompts a la IA.
5. **Adjuntos Sensibles en el Servidor**: Resuelta con la política de adjuntos efímeros (C06 EPHEMERAL), eliminando archivos temporales de evaluaciones tras su procesamiento.

---

### 7. ¿Qué falencias estratégicas siguen ABIERTAS?
Riesgos que el software aún no resuelve de forma completa:
1. **Fricción de Entrada y Carga Inicial**: Sin importador masivo de nóminas desde Excel ni conexión con Google Classroom/SIGE, un profesor nuevo enfrenta una alta barrera de digitación manual.
2. **Promesa Incompleta de Automatización**: Al no haber Flow Builder visual ni mensajería externa directa, el valor de "automatizar el trabajo rutinario" se reduce a asistentes modulares donde el docente sigue haciendo clic en cada etapa.
3. **Ausencia de Vista Institucional para Directivos**: Al no estar cableada la Control Tower en la interfaz, la venta a colegios o municipios carece de un panel donde el sostenedor justifique la inversión.
4. **Dependencia del Dispositivo del Docente**: La mensajería depende de que el profesor tenga WhatsApp Web abierto en su computador y copie/pegue los textos uno por uno.

---

### 8. ¿Qué SÓLO puede validarse con usuarios, mercado y en Producción?
Métricas y supuestos comerciales que ningún test de software puede dar por aprobados:
1. **Disposición a Pagar (Willingness to Pay)**: Si los docentes chilenos o latinoamericanos pagarán $22 USD/mes de su bolsillo por la suscripción Profe A+.
2. **Ahorro Efectivo de 10 Horas Semanales**: Si la reducción de tiempo en planificaciones y correcciones se traduce en una mejora real y percibida en la calidad de vida docente.
3. **Retención y Churn**: Si los profesores mantienen activa su suscripción durante los meses de vacaciones (enero, febrero, julio).
4. **Venta B2B a Colegios**: Si los equipos directivos están dispuestos a contratar licencias institucionales integrales.
5. **Net Promoter Score (NPS)** y recomendación boca a boca entre pares.
6. **Defendibilidad frente a herramientas gratuitas de Big Tech** (ChatGPT gratuito, Google Workspace for Education).

---

### 9. ¿Cuáles son los P0 REALES para cerrar la propuesta de valor?
Las cuatro intervenciones críticas e indispensables para que el producto sea indiscutiblemente superior a una IA genérica:
1. **P0-1: Cablear el Motor Curricular en la UI**: Reemplazar los campos de texto libre de OAs en los wizards por un selector interactivo conectado al catálogo oficial de Bases Curriculares MINEDUC (`CANONICAL_BASELINE_OAS`).
2. **P0-2: Cablear el Motor de Alerta Temprana Multi-Factor**: Conectar `computeCompositeRiskScore` en `/app/alertas` para que las alertas muestren el análisis cruzado de notas + asistencia y sugieran el plan formativo correspondiente.
3. **P0-3: Deep-Link Directo a WhatsApp**: Agregar en cada mensaje a apoderado un botón "Enviar por WhatsApp" que abra `https://wa.me/[telefono]?text=[mensaje_codificado]`, eliminando la fricción de copiar y buscar el contacto manualmente.
4. **P0-4: Galería de Automatizaciones Activables**: Crear una pantalla `/app/automatizaciones` donde el docente vea los 29 flujos normativos (MF/RF/HERO) y pueda encenderlos o apagarlos con un switch sencillo, ejecutando las acciones a través del `outbox-processor`.

---

### 10. Los Tres Casos de Uso Killer más Cercanos a estar 100% Completos
1. **Planificación Curricular Conectada (Plan Mensual → Semanas → Materiales → Prueba Imprimible)**: Listo al 90%. El profesor genera un mes completo alineado y descarga la prueba en PDF/DOCX. Solo falta el selector interactivo de OAs.
2. **Corrección Asistida con Rúbrica y Registro en Libro de Notas**: Listo al 85%. Corrige respuestas con pauta, genera retroalimentación y guarda notas. Solo falta la importación masiva de respuestas desde fotos/planillas.
3. **Escudo de Alerta Temprana y Mensaje Formativo al Apoderado**: Listo al 85%. Detecta notas bajas, sugiere tareas remediales y redacta el mensaje empático para la familia. Solo falta el enlace de envío directo por WhatsApp y el scoring multi-factor visible.

---

## 2. Matriz de Auditoría de Falencias Estratégicas

| FALENCIA | MITIGACIÓN IMPLEMENTADA | EVIDENCIA | RIESGO RESIDUAL | TIPO DE VALIDACIÓN FALTANTE | STATUS |
|---|---|---|---|---|---|
| **1. Dependencia de Proveedores IA** | Arquitectura multi-proveedor desacoplada en AIOrch con fallbacks locales | `src/lib/ai-orchestration/`, `ai_model_registry_versions` | Si caen las APIs externas, solo operan borradores locales básicos | Pruebas de estrés de failover bajo carga | `MITIGATED_TECHNICALLY` |
| **2. Costos de Inferencia y Presupuesto** | Límites mensuales por plan, self-budgeting y modelos compactos (Flash) | `src/lib/entitlement-service.ts`, `data-limits.ts` | Variación imprevista de tarifas por token en los proveedores de IA | Validación de margen unitario en producción | `MITIGATED_TECHNICALLY` |
| **3. Diferenciación frente a IA General** | Flujos estructurados conectados con cursos, alumnos, notas y rúbricas | Relaciones foráneas en Postgres, RLS y asistentes guiados | Docentes acostumbrados a la inmediatez de un chat libre no estructurado | Prueba de adopción docente en aula real | `PARTIALLY_MITIGATED` |
| **4. Complejidad Funcional y Fatiga** | Asistentes modulares en 2 pasos con validaciones previas y textos claros | `monthly-plan-wizard.tsx`, `test-prep-wizard.tsx` | Módulos avanzados requieren navegar entre distintas pantallas | Pruebas de usabilidad con docentes no técnicos | `PARTIALLY_MITIGATED` |
| **5. Adopción Docente Inicial** | Vistas previas sin registro y onboarding guiado | `conoce-profea/page.tsx`, banners en cada página | Resistencia al cambio tecnológico y falta de tiempo para explorar | Validación de retención y activación en mercado | `MARKET_VALIDATION_REQUIRED` |
| **6. Calidad Variable y Alucinación** | Revisión y aprobación humana obligatoria antes de cualquier persistencia | `status: "approved"`, `terms-gate.tsx`, legal guards | Docentes que aprueben sin leer con atención los contenidos | Monitoreo de calidad y feedback cualitativo | `MITIGATED_TECHNICALLY` |
| **7. Privacidad de Menores** | Minimización de PII, ofuscación de nombres y adjuntos efímeros | `buildMessageAiSafeContext`, `private_grading_attachments` | Errores del docente al ingresar PII en campos de texto libre | Auditoría de sanitización de inputs | `MITIGATED_TECHNICALLY` |
| **8. Cumplimiento Normativo (Ley 21.719)** | Servicio de derechos ARCOP y clasificación de brechas de 72 horas | `src/lib/data-lifecycle/chile-law-21719-service.ts` | Falta formulario web público para que los apoderados ejerzan derechos | Certificación legal ante regulador | `PARTIALLY_MITIGATED` |
| **9. Escalabilidad Técnica** | Server Actions stateless, pool de conexiones Postgres y build Turbopack | `npm run build` PASS, 2.425 tests Vitest PASS | Concurrencia masiva simultánea en semanas de cierre de semestre | Pruebas de carga con 10.000 usuarios concurrentes | `PARTIALLY_MITIGATED` |
| **10. Integraciones con Ecosistemas** | Contratos de arquitectura definidos en `partner-api-types.ts` | `partner-api-types.ts`, `communication-hub-types.ts` | No existen conectores reales con Google Classroom, SIGE ni Teams | Desarrollo e integración con APIs de terceros | `UNMITIGATED` |
| **11. Soporte Docente y Acompañamiento** | Tooltips informativos, preguntas frecuentes y validaciones en línea | `ProfeaPlusFAQ.tsx`, `ContentLimitNotice.tsx` | Ausencia de chat de soporte en vivo o mesa de ayuda pedagógica | Operación de servicio al cliente en producción | `PARTIALLY_MITIGATED` |
| **12. Competencia de Big Tech** | Enfoque hiperlocal en currículum chileno y marcos normativos locales | `CANONICAL_BASELINE_OAS`, marcos de evaluación formativa | Google o Microsoft integrando IA directamente en Classroom/Word | Validación de lealtad y diferenciación de marca | `MARKET_VALIDATION_REQUIRED` |
| **13. Sostenibilidad Financiera** | Modelo de suscripción plana a $22 USD/mes sin créditos individuales | `src/app/app/billing/page.tsx`, `entitlement-service.ts` | Churn elevado en períodos de vacaciones escolares | Cohortes de facturación a 6 y 12 meses | `MARKET_VALIDATION_REQUIRED` |
| **14. Riesgo Regulatorio MINEDUC** | Alineación explícita con Decretos de Evaluación (Dec. 67) y Bases | Textos de fundamentación pedagógica en informes | Cambios intempestivos en las directrices de uso de IA del Estado | Comité asesor pedagógico externo | `PARTIALLY_MITIGATED` |
| **15. Riesgo Reputacional por Errores** | Deslindes claros: la IA asiste, el docente valida y es responsable | `responsabilidad-docente/page.tsx`, `terms-gate.tsx` | Un docente que envíe un reporte con errores graves culpando a la app | Campañas de alfabetización en IA docente | `MITIGATED_TECHNICALLY` |
| **16. Obsolescencia Tecnológica** | Registro desacoplado de modelos y versionado de prompts | `ai_model_registry_versions`, `promptVersion: "v18"` | Lanzamiento de nuevas generaciones de modelos con APIs incompatibles | Mantenimiento continuo del orquestador | `MITIGATED_TECHNICALLY` |
| **17. Cobertura Curricular Completa** | OAs fundamentales incorporados; estructura extensible por asignatura | `CANONICAL_BASELINE_OAS` en `curriculum-engine-service.ts` | OAs de asignaturas electivas o técnicas no incorporados aún | Digitalización completa de planes y programas | `PARTIALLY_MITIGATED` |
| **18. Percepción Precio / Valor** | Plan Gratis permanente y Profe A+ a precio accesible ($22/mes) | Comparativa en `/app/billing` y tabla de beneficios | Docentes que consideran que las herramientas deberían costearlas el colegio | Validación de conversión de Gratis a Profe A+ | `MARKET_VALIDATION_REQUIRED` |

---

## 3. Detalle de los Tres Casos de Uso Killer

```mermaid
graph TD
    subgraph Caso 1: Planificación Curricular Conectada
        A1[Docente ingresa a Planificación] --> A2[Define Asignatura y Nivel]
        A2 --> A3[IA propone distribución en 4 semanas]
        A3 --> A4[Docente revisa y aprueba mapa]
        A4 --> A5[IA genera guías y evaluaciones de la semana]
        A5 --> A6[Exportación a DOCX/PDF listo para el aula]
    end

    subgraph Caso 2: Evaluación con Rúbrica y Calificación Asistida
        B1[Docente selecciona Rúbrica Analítica] --> B2[Ingresa respuestas de alumnos]
        B2 --> B3[Grafo IA califica y redacta feedback formativo]
        B3 --> B4[Docente ajusta y aprueba cada retroalimentación]
        B4 --> B5[Notas persisten automáticamente en el Libro]
        B5 --> B6[Se disparan sugerencias de refuerzo diferenciado]
    end

    subgraph Caso 3: Alerta Temprana y Mensajería a la Familia
        C1[Nota roja o inasistencia registrada] --> C2[Alerta visible en el panel del docente]
        C2 --> C3[Docente pulsa Redactar mensaje a apoderado]
        C3 --> C4[IA redacta borrador en tono empático y formal]
        C4 --> C5[Docente revisa y pulsa Copiar para WhatsApp]
        C5 --> C6[Cierre del ciclo de acompañamiento escolar]
    end
```

### Caso Killer 1: Planificación Curricular Conectada de Punta a Punta
- **Estado Actual**: `E2E_USER_READY` (estructura y persistencia) / `E2E_SAFE_OFF_READY` (generación de contenidos con IA).
- **Pasos Actuales**:
  1. Navegar a `/app/planificacion-mensual` y pulsar "Nueva planificación".
  2. Seleccionar curso, asignatura, nivel, mes y cantidad de semanas (4 o 5).
  3. Ingresar el objetivo general y pauta del mes.
  4. La IA genera la distribución semanal de OAs en `/app/planificacion-mensual/[id]`.
  5. El docente aprueba las semanas con un clic.
  6. Pulsar "Generar materiales didácticos" para obtener guías y pautas.
  7. Derivar a `/app/preparacion-pruebas` y exportar en DOCX/PDF real.
- **Partes Listas de Punta a Punta**: Wizard de 2 pasos, persistencia en 4 tablas de base de datos bajo RLS, revalidación de ruta, control de límites de texto y exportadores reales a PDF/DOCX.
- **Partes Faltantes**: Selector interactivo de OAs oficiales chilenos para no tener que tipear el objetivo a mano.
- **Fricción**: Mínima. Es el flujo más maduro, pulido y profesional de la plataforma.
- **Qué falta para demostración perfecta**: Poblar 2 cursos de prueba y vincular el combobox de OAs del `curriculum-engine-service.ts`.

---

### Caso Killer 2: Corrección Asistida con Rúbrica y Libro de Notas
- **Estado Actual**: `E2E_SAFE_OFF_READY` (corrección y feedback) / `E2E_USER_READY` (rúbricas y libro de notas).
- **Pasos Actuales**:
  1. Diseñar una rúbrica en `/app/evaluaciones/rubricas` o seleccionar una de la biblioteca.
  2. Crear una evaluación en `/app/evaluaciones` asignándole la rúbrica y el curso.
  3. Ir a `/app/evaluar`, seleccionar alumno e ingresar su respuesta.
  4. La IA evalúa criterio por criterio y entrega un puntaje sugerido con feedback formativo.
  5. El profesor puede editar el puntaje o el comentario y presiona "Guardar y registrar".
  6. Las notas se consolidan automáticamente en `/app/evaluaciones/resultados` y el libro de notas.
- **Partes Listas de Punta a Punta**: Editor visual de rúbricas con JSONB validado, orquestación de corrección con LangGraph, persistencia en `grading_records` y `gradebook_entries` bajo RLS, y visor de resultados.
- **Partes Faltantes**: Subida masiva de respuestas mediante fotos de evaluaciones escritas o planillas.
- **Fricción**: Para cursos de 40 alumnos, evaluar uno por uno tipeando respuestas en la web consume tiempo.
- **Qué falta para demostración perfecta**: Tener un examen de muestra pre-cargado con 3 respuestas de alumnos para ejecutar la corrección en vivo en 30 segundos.

---

### Caso Killer 3: Escudo de Acompañamiento (Alerta → Pendiente → Apoderado)
- **Estado Actual**: `E2E_USER_READY` (alertas y tareas) / `E2E_SAFE_OFF_READY` (borrador de mensaje).
- **Pasos Actuales**:
  1. Al registrarse calificaciones deficientes o ausencias, el sistema genera una alerta en `/app/alertas`.
  2. El profesor revisa la lista de alertas abiertas clasificadas por criticidad.
  3. Presiona "Generar pendientes desde alertas" o "Redactar comunicación".
  4. El asistente de comunicaciones en `/app/comunicaciones` pre-carga el nombre del estudiante y el motivo del aviso.
  5. La IA redacta el mensaje respetando el estilo de redacción configurado por el profesor.
  6. El profesor revisa, aprueba y presiona "Copiar mensaje" para enviarlo por WhatsApp.
- **Partes Listas de Punta a Punta**: Detección de condiciones de alerta en base de datos, generación de tareas en `teacher_tasks`, wizard de redacción contextualizado y perfiles de estilo docente.
- **Partes Faltantes**: El envío directo por WhatsApp con un solo clic mediante enlace directo (`wa.me`) y el cálculo multi-factor cruzado en la vista de alertas.
- **Fricción**: El docente debe salir de la app, abrir WhatsApp y pegar el mensaje manualmente.
- **Qué falta para demostración perfecta**: Añadir un botón que abra el deep-link directo de WhatsApp con el número del apoderado pre-cargado.
