# PROFE A+ — Plan de Cierre de los Tres Casos de Uso Killer

**Fase**: `P0_PRODUCT_CLOSURE_PLANNING`  
**Objetivo**: Transformar los tres flujos estratégicos de PROFE A+ en experiencias de usuario completas, sin fricción y demostrables frente a un docente o directivo escolar.

---

## Caso de Uso Killer 1: Planificación Curricular Conectada

> **Propuesta de Valor**: *"Del programa oficial del Ministerio a la prueba impresa lista para fotocopiar en menos de 10 minutos, con objetivos alineados y materiales estructurados."*

```text
[Bases Curriculares MINEDUC]
             │ (P0-01 Combobox Selector)
             ▼
[Planificación Mensual (4-5 semanas)] ──► [Generación de Materiales Didácticos] ──► [Preparación de Prueba (PDF/DOCX Real)]
```

- **`CURRENT_FLOW`**:
  1. Docente ingresa a `/app/planificacion-mensual` y abre el wizard.
  2. Escribe a mano el objetivo o pega texto de una pestaña externa.
  3. Solicita a la IA la distribución semanal.
  4. Aprueba las semanas generadas en `/app/planificacion-mensual/[id]`.
  5. Pulsa "Generar materiales didácticos" para crear guías y rúbricas.
  6. Navega por separado a `/app/preparacion-pruebas`, vuelve a tipear el tema y genera la prueba para exportar a PDF/DOCX.
- **`TARGET_FLOW`**:
  1. Docente entra a `/app/planificacion-mensual` y selecciona Curso ("4° Básico").
  2. El asistente auto-filtra y despliega los OAs oficiales del MINEDUC para Lenguaje/Matemáticas/Ciencias.
  3. El docente marca los 2 OAs que trabajará en el mes con 1 clic (o elige redactar uno propio).
  4. La IA genera el mapa mensual alineado con los indicadores exactos del OA.
  5. En el detalle del plan, cada semana tiene el botón directo *"Crear prueba de esta semana"*, que pre-carga los OAs e indicadores en `/app/preparacion-pruebas`.
  6. Con un clic genera la pauta y descarga el archivo DOCX con membrete escolar listo para imprimir.
- **`CURRENT_FRICTION`**:
  - Tipeo manual de textos largos de OAs ministeriales.
  - Desconexión en el traspaso de la semana planificada al generador de pruebas (el profesor debe volver a seleccionar curso y reescribir contenidos).
- **`P0_GAP`**:
  - `GAP-P0-01`: Conexión de `curriculum-engine-service.ts` a la UI.
- **`REUSED_COMPONENTS`**:
  - `src/lib/curriculum/curriculum-engine-service.ts` (`CANONICAL_BASELINE_OAS`, `getObjectivesByLevelAndSubject`).
  - `src/components/monthly-planning/monthly-plan-wizard.tsx`.
  - `src/components/test-prep/test-prep-wizard.tsx`.
  - Exportadores de documentos en `src/app/api/exports/test-prep/[id]/route.ts`.
- **`NEW_COMPONENTS`**:
  - `src/components/curriculum/curriculum-oa-picker.tsx` (selector con búsqueda en vivo y badges de eje).
  - `src/app/actions/curriculum.ts` (Server Action para consultar OAs canónicos).
- **`DB_CHANGES`**:
  - **Ninguno**. Se utiliza el campo existente `monthly_plans.general_objective` y `monthly_plan_weeks.proposed_objectives`.
- **`SECURITY`**:
  - Los OAs son información pública del Estado; validación server-side previene inyecciones en los campos de texto.
  - Validación de cuotas de generación por plan.
- **`TESTS`**:
  - `tests/unit/curriculum-picker.test.ts`: filtrado por nivel/asignatura y selección correcta.
  - `tests/integration/connected-planning-flow.test.ts`: flujo completo desde selección de OA hasta exportación DOCX.
- **`UX_ACCEPTANCE_CRITERIA`**:
  1. Al seleccionar "Matemáticas" y "4° Básico", el selector lista inmediatamente los OAs oficiales (ej. "OA 04", "OA 09").
  2. El docente puede seleccionar un OA oficial o cambiar al modo "Redacción personalizada" sin perder datos.
  3. Desde la vista de una semana planificada, el botón "Preparar evaluación" abre el wizard con el OA y contenidos ya cargados.
- **`DEFINITION_OF_DONE`**:
  - Un docente puede generar un mes completo y descargar su prueba en PDF en menos de 5 clics de configuración, sin escribir una sola palabra de texto curricular a mano.

---

## Caso de Uso Killer 2: Corrección Asistida con Rúbrica y Libro de Notas

> **Propuesta de Valor**: *"Corrige evaluaciones abiertas en minutos con retroalimentación formativa coherente, rúbrica estandarizada y registro directo en el libro de clases sin doble digitación."*

```text
[Biblioteca de Rúbricas Analíticas]
             │
             ▼
[Corrección con IA (LangGraph Review)] ──► [Aprobación / Ajuste Docente] ──► [Libro de Notas y Estadísticas]
```

- **`CURRENT_FLOW`**:
  1. Docente ingresa o selecciona una rúbrica en `/app/evaluaciones/rubricas`.
  2. Crea la evaluación en `/app/evaluaciones`.
  3. Va a `/app/evaluar`, elige al estudiante y tipea o pega su respuesta.
  4. La IA sugiere puntajes por criterio y redacta comentarios formativos.
  5. El docente ajusta y pulsa "Guardar y registrar".
  6. La nota se actualiza en `/app/evaluaciones/resultados`.
- **`TARGET_FLOW`**:
  1. Mismo flujo de base, agregando selector rápido de alumno en carrusel (*"Siguiente alumno"* con tecla de atajo `Tab` o `Enter`).
  2. Posibilidad de pegar una respuesta breve o dictar por voz usando reconocimiento nativo del navegador.
  3. Si la calificación es insuficiente ($< 4.0$ en escala chilena), el sistema despliega un toast de 1 clic: *"¿Deseas generar una sugerencia de refuerzo para [Nombre Alumno]?"* derivando a `/app/reforzamiento`.
  4. Las notas consolidadas en el libro permiten descargar la planilla en formato estándar para firmas escolares.
- **`CURRENT_FRICTION`**:
  - Entrada de alumnos de uno en uno con recarga de página intermedia.
  - La sugerencia de refuerzo tras una mala nota no se enlaza de forma fluida.
- **`P0_GAP`**:
  - Enlace directo entre corrección deficiente y generación de refuerzo formativo.
- **`REUSED_COMPONENTS`**:
  - Grafo multi-agente de corrección en `src/lib/ai/graph/grading/workflow.ts`.
  - Server actions `grading.ts`, `grading-persistence.ts`, `gradebook.ts`.
  - Componentes de rúbricas `rubric-editor.tsx`, `rubric-table.tsx`.
- **`NEW_COMPONENTS`**:
  - `src/components/evaluations/grading-quick-navigator.tsx` (navegación rápida entre estudiantes del curso durante la corrección).
  - Toast de acción contextual al registrar nota roja.
- **`DB_CHANGES`**:
  - **Ninguno**. Reutiliza tablas existentes `grading_records`, `gradebook_entries` y `reinforcement_suggestions`.
- **`SECURITY`**:
  - **Human-in-the-Loop estricto**: La IA jamás persiste una nota en el libro de clases sin que el docente haya pulsado el botón de confirmación.
  - C06 EPHEMERAL: si se adjuntaron fotos de respuestas, los archivos se marcan como temporales.
- **`TESTS`**:
  - `tests/integration/grading-to-gradebook.test.ts`: confirmación de que el puntaje de la rúbrica calcula exactamente la nota final y persiste en `gradebook_entries` bajo RLS.
- **`UX_ACCEPTANCE_CRITERIA`**:
  1. Al calificar a un alumno, presionar "Guardar y siguiente" avanza de inmediato al siguiente alumno de la lista sin volver al menú anterior.
  2. Si la nota es inferior a 4.0, aparece la opción de crear tarea remedial en 1 clic.
  3. El libro de notas recalcula en tiempo real el promedio del curso.
- **`DEFINITION_OF_DONE`**:
  - Un docente puede calificar las respuestas de 5 alumnos consecutivos en menos de 3 minutos, viendo sus notas reflejadas de inmediato en el libro de clases.

---

## Caso de Uso Killer 3: Acompañamiento Escolar (Alerta → Pendiente → Familia)

> **Propuesta de Valor**: *"Detecta oportunamente el riesgo escolar, organiza tus acciones pedagógicas y comunícate con la familia en un tono profesional y cercano por WhatsApp en un solo clic."*

```text
[Detección Multi-Factor (Notas + Asistencia)]
             │ (P0-02 Alerta Explicada)
             ▼
[Plan de Acción / Tarea Pendiente] ──► [Borrador Empático en Estilo Docente] ──► [WhatsApp Deep-Link Directo] (P0-03)
```

- **`CURRENT_FLOW`**:
  1. Docente entra a `/app/alertas` y ve alertas simples ("Nota pendiente", "Alumno ausente").
  2. Pulsa "Generar pendientes desde alertas".
  3. Va a `/app/pendientes`, busca la tarea y pulsa "Redactar comunicación".
  4. En `/app/comunicaciones`, la IA redacta el mensaje.
  5. El docente pulsa "Copiar al portapapeles".
  6. Abre WhatsApp Web, busca el contacto del apoderado, pega y envía.
- **`TARGET_FLOW`**:
  1. En `/app/alertas`, el estudiante aparece con tarjeta destacada de **Riesgo Multi-Factor Formativo**: *"Juan Pérez: Calificaciones en baja (60%) y 3 inasistencias en el mes (40%)"*.
  2. Botón directo en la tarjeta: **"Contactar Apoderado"**.
  3. Se abre el asistente de mensajes con el contexto pre-cargado automáticamente (motivo de preocupación, notas y asistencia).
  4. La IA genera el mensaje en el tono personalizado del profesor (ej. cercano y constructivo).
  5. Aparece el botón verde destacado **"Abrir en WhatsApp"**.
  6. Al hacer clic, se abre una pestaña con WhatsApp Web / App dirigida directamente al teléfono del apoderado con el mensaje ya escrito en la caja de texto.
  7. El docente solo presiona "Enviar" en WhatsApp.
  8. La alerta se marca como *En Seguimiento* y queda constancia en el historial.
- **`CURRENT_FRICTION`**:
  - Navegación fragmentada entre 3 pantallas (`/app/alertas` $\rightarrow$ `/app/pendientes` $\rightarrow$ `/app/comunicaciones`).
  - Copiar y pegar manual; necesidad de buscar el número del apoderado en otra libreta.
- **`P0_GAP`**:
  - `GAP-P0-02` (Motor multi-factor en `/app/alertas`).
  - `GAP-P0-03` (WhatsApp Deep-Link directo).
- **`REUSED_COMPONENTS`**:
  - `src/lib/early-warning/early-warning-service.ts` (`computeCompositeRiskScore`).
  - `src/lib/communications/communication-hub-service.ts` (`validateChannelConsent`).
  - `src/app/actions/messages.ts`, `src/app/actions/alerts.ts`.
  - Componente `message-wizard.tsx`.
- **`NEW_COMPONENTS`**:
  - `src/components/alerts/composite-risk-card.tsx` (tarjeta de alerta enriquecida con desglose explicativo).
  - `src/components/messages/whatsapp-deeplink-button.tsx` (botón de apertura segura con sanitización de número).
- **`DB_CHANGES`**:
  - **Ninguno**. El número del apoderado se almacena en `students.notes` (o payload de mensaje) y la auditoría se guarda en `messages.payload`.
- **`SECURITY`**:
  - El enlace generado no viaja por servidores de terceros no autorizados; es un enlace estándar de cliente `wa.me`.
  - Enmascaramiento de números en logs de auditoría.
- **`TESTS`**:
  - `tests/unit/phone-sanitization.test.ts`: validación de prefijos chilenos (+569) y rechazo de formatos inválidos.
  - `tests/integration/alert-to-whatsapp-flow.test.ts`: flujo completo desde detección de riesgo compuesto hasta generación de URL codificada.
- **`UX_ACCEPTANCE_CRITERIA`**:
  1. Desde la alerta, con 1 solo clic se llega al redactor con todos los datos del alumno y de la alerta ya cargados.
  2. El botón "Abrir en WhatsApp" genera un enlace `wa.me` válido con el número del apoderado y el texto codificado en URI.
  3. Si no hay teléfono registrado, el sistema solicita el número en un campo ágil y ofrece siempre el botón alternativo de copiar al portapapeles.
- **`DEFINITION_OF_DONE`**:
  - Un docente puede pasar de ver una alerta de rendimiento a tener el chat de WhatsApp abierto con el apoderado con el mensaje redactado en **menos de 60 segundos**.
