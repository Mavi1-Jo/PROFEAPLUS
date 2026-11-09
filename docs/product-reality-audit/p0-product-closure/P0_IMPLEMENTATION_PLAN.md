# PROFE A+ — Plan de Implementación P0: Cierre Funcional de Punta a Punta

**Fase**: `P0_PRODUCT_CLOSURE_PLANNING`  
**Objetivo Estratégico**: `BACKEND / PARTIAL → USER-VISIBLE END-TO-END VALUE`  
**Regla de Oro**: No agregar complejidad técnica nueva; conectar el runtime ya certificado con la experiencia visible del docente para eliminar fricción y trabajo manual.

---

## 1. Visión Ejecutiva y Principios de Diseño

La auditoría funcional física confirmó que PROFE A+ cuenta con un backend maduro, 80 migraciones verificadas, 97 tablas con RLS y más de 2.400 tests unitarios y de integración. Sin embargo, capacidades avanzadas de alto impacto (Curriculum Engine, Early Warning Multi-Factor, Catálogo de 29 Automatizaciones y Mensajería Directa) viven actualmente confinadas en archivos de biblioteca o registros en código.

Este plan no construye nuevas abstracciones arquitectónicas ni añade módulos de roadmap futuro. Se concentra exclusivamente en **cuatro líneas de trabajo (P0-01 a P0-04)** orientadas a cerrar los tres casos de uso killer de la plataforma.

---

## 2. Líneas de Trabajo P0 (Workstreams)

### P0-01 — Curriculum Engine → UI (Alineación Curricular Oficial)

#### Diagnóstico Físico Actual
- **Fuente de Datos Existente**: `CANONICAL_BASELINE_OAS` en `src/lib/curriculum/curriculum-engine-service.ts` con objetivos de aprendizaje oficiales de Chile (MINEDUC) para Lenguaje, Matemáticas y Ciencias en Educación Básica.
- **Fricción Docente Actual**: En `MonthlyPlanWizard` y `TestPrepWizard`, el profesor debe transcribir manualmente el objetivo o copiarlo desde una pestaña externa, lo que genera errores tipográficos e impide análisis curricular posterior.
- **Solución Propuesta**: Crear un selector desplegable con búsqueda (`CurriculumOaPicker`) que filtre automáticamente los OAs por asignatura (`subject`), nivel (`level`) y país (`country: "CL"`), permitiendo además la redacción libre como fallback.

#### Especificación Técnica
1. **Server Action**: Crear `src/app/actions/curriculum.ts` con la función:
   ```typescript
   export async function getCurriculumObjectives(params: {
     subject?: string;
     level?: string;
     country?: string;
     query?: string;
   }): Promise<ActionResult<LearningObjective[]>>
   ```
   Invoca directamente `getObjectivesByLevelAndSubject` de `curriculum-engine-service.ts`.
2. **Componente de Interfaz**: `src/components/curriculum/curriculum-oa-picker.tsx`:
   - Búsqueda en vivo por código (ej. "OA 01") o palabras clave (ej. "fracciones").
   - Muestra badge de eje curricular (ej. "Lectura", "Números y Operaciones").
   - Opción explícita: *"Ingresar objetivo personalizado / no listado"* (fallback manual garantizado).
3. **Puntos de Integración en UI**:
   - `src/components/monthly-planning/monthly-plan-wizard.tsx` (Paso 1: Objetivo General; Paso 2: Documento curricular).
   - `src/components/test-prep/test-prep-wizard.tsx` (Paso 1: Selección de OA a evaluar).
4. **Persistencia**: Reutiliza columnas existentes `general_objective` (`monthly_plans`), `proposed_objectives` (`monthly_plan_weeks`) y `learning_objective` (`test_prep_questions`). **0 migraciones de base de datos requeridas**.
5. **Verificación**: Tests unitarios en `tests/unit/curriculum-engine-ui.test.ts` validando filtrado, selección y fallback manual.
6. **Dataset Curricular**: `CANONICAL_BASELINE_OAS` cuenta con 6 OAs canónicos de referencia (Chile MINEDUC 2018 para Básica y Media en Lenguaje, Matemáticas, Ciencias e Historia). La UI muestra explícitamente estos OAs como catálogo base de ejemplares oficiales e incorpora un fallback manual de redacción libre garantizado para cualquier curso, nivel o país.

---

### P0-02 — Early Warning Multi-Factor → `/app/alertas`

#### Diagnóstico Físico Actual
- **Algoritmo Existente**: `computeCompositeRiskScore` en `src/lib/early-warning/early-warning-service.ts`.
- **Fricción Docente Actual**: `/app/alertas` muestra alertas atómicas aisladas (ej. "Alumno ausente" o "Nota roja"), sin cruzar variables ni explicar el porqué, arriesgando estigmatización de alumnos por una sola mala calificación.
- **Solución Propuesta**: Conectar el evaluador multi-factor a la pantalla de alertas para mostrar el **Índice de Riesgo Formativo** (combinación ponderada de notas + asistencia + tareas, exigiendo al menos 2 fuentes activas).

#### Especificación Técnica
1. **Integración en Server Action**: En `src/app/actions/alerts.ts`, enriquecer `getAlertSummary` y `getAlerts`:
   - Agrupar señales observadas en `evaluations`, `gradebook_entries` y `alerts` del curso.
   - Si un alumno tiene $\ge 2$ fuentes de alerta, calcular el score compuesto con `computeCompositeRiskScore`.
2. **Componente de Interfaz**: `src/components/alerts/composite-risk-card.tsx`:
   - Badge visual no estigmatizante: `Atención Prioritaria` (rojo) o `Acompañamiento Formativo` (ámbar).
   - Acordeón explicativo: *"Por qué se sugiere apoyo: Calificaciones recientes (60%) + Asistencia (40%)"*.
   - Botón de acción inmediata: *"Iniciar Plan de Apoyo"* (deriva a `/app/reforzamiento` con datos pre-cargados).
3. **Persistencia**: Se almacena el desglose explicativo en el campo existente `recommended_action` o payload JSON de la tabla `alerts`. **0 migraciones de base de datos requeridas**.
4. **Guardrail de Seguridad**: Prohibición explícita de diagnósticos psicológicos o clínicos; lenguaje 100% formativo y pedagógico.

---

### P0-03 — Comunicación → WhatsApp Deep-Link

#### Diagnóstico Físico Actual
- **Capacidad Actual**: El docente genera borradores empáticos en `/app/comunicaciones`, pero para enviarlos debe pulsar "Copiar", abrir WhatsApp Web por su cuenta, buscar el contacto del apoderado y pegar el texto.
- **Solución Propuesta**: Botón directo **"Abrir en WhatsApp"** que genera un enlace seguro `https://wa.me/{telefono}?text={mensaje_codificado}`, pre-cargando el chat con el apoderado con 0 costo de API externa.

#### Especificación Técnica
1. **Sanitización de Teléfono**: En `src/lib/communications/phone-utils.ts`:
   - Formateo y normalización automática de teléfonos chilenos (`+56 9 XXXXXXXX` $\rightarrow$ `569XXXXXXXX`).
   - Normalización para números internacionales estándar E.164.
   - Enmascaramiento para visualización y logs (`+56 9 **** 5678`).
   - Modal ágil si el estudiante no tiene teléfono registrado, con opción de guardarlo directamente en su ficha con consentimiento.
2. **Persistencia Canónica (Preimplementation Reality Check)**:
   - **Migración Requerida**: `20260921000000_p0_guardian_contacts.sql`.
   - Agrega a `public.students`: `guardian_name text`, `guardian_phone text`, `guardian_relationship text`, `guardian_consent_status text DEFAULT 'GRANTED'`.
   - Agrega a `public.messages`: `delivery_channel text DEFAULT 'in_app'`, `whatsapp_opened_at timestamptz`.
   - Esto evita almacenar teléfonos en campos semánticamente incorrectos (`notes`) y garantiza aislamiento RLS.
3. **Componente de Interfaz**: `src/components/messages/whatsapp-deeplink-button.tsx` integrado en `src/components/messages/message-wizard.tsx`:
   - Botón principal: `Abrir en WhatsApp` (color verde esmeralda con icono oficial).
   - Modal de confirmación previa con previsualización del texto final y advertencia de no auto-envío (el profesor mantiene control final en WhatsApp).
   - Botón secundario: `Copiar al portapapeles` (fallback garantizado).
4. **Auditoría y Consentimiento**:
   - Al pulsar "Abrir", invoca Server Action `recordWhatsAppDeepLinkOpened` registrando `delivery_channel = 'whatsapp_deeplink'` y `whatsapp_opened_at`.
   - Valida consentimiento del apoderado (`guardian_consent_status === 'GRANTED'`).
5. **Privacidad y Costo**:
   - El mensaje codificado en URL no incluye PII sensible (RUT, notas de terceros, diagnósticos clínicos).
   - Cero uso de Meta Cloud API, cero costo financiero externo.

---

### P0-04 — Catálogo y Activación de Automatizaciones (Automation Hub)

#### Diagnóstico Físico Actual
- **Capacidad Actual**: 29 flujos normativos (MF01–MF12, RF01–RF14, HERO01–HERO03) residen en `flow-template-registry.ts` con tipado estricto y risk tiers (R0 a R3), pero el profesor no tiene cómo descubrirlos ni activarlos en la interfaz.
- **Solución Propuesta (Anti-Bloat)**: **NO** construir un canvas drag-and-drop interactivo. Diseñar una **Galería de Automatizaciones** en `/app/automatizaciones` que permita explorar plantillas, simularlas en modo seguro y activarlas mediante switches.

#### Especificación Técnica
1. **Ruta y Página**: `src/app/app/automatizaciones/page.tsx`:
   - Pestañas temáticas: *Planificación*, *Evaluación y Feedback*, *Alertas y Familia*, *Recursos*.
   - Tarjetas de plantilla con nombre, descripción, disparador y badge de criticidad (R0 Autonómico a R3 Aprobación Humana Requerida).
2. **Modal de Detalle y Simulación**: `src/components/automation/automation-detail-modal.tsx`:
   - Muestra diagrama secuencial de pasos.
   - Botón *"Simular flujo en borrador"*: ejecuta `outbox-processor.ts` en dry-run mostrando qué datos generaría sin escribir en base de datos.
3. **Activación y Persistencia (Sin Migración)**:
   - Reutiliza al 100% las tablas ya existentes creadas en `20260904000000_ae1_p0_automation_engine_foundation.sql`: `public.automation_definitions` (`status: 'active' | 'paused'`), `public.automation_definition_versions` (almacena `template_id`), `public.automation_executions` y `public.automation_execution_steps`.
   - **0 migraciones de base de datos requeridas para P0-04**.
4. **Historial de Ejecuciones**: Tabla visual leyendo `automation_executions` para que el docente audite qué flujos se han disparado y cuándo.
5. **Reutilización**: Consume 100% de `flow-template-registry.ts`, `action-registry.ts` y `outbox-processor.ts`.

---

## 3. Secuencia Física de Implementación Recomendada

No se debe seguir el orden numérico arbitrario. Se propone un orden basado en **menor esfuerzo inicial, menor riesgo técnico y máximo impacto docente inmediato**:

```text
┌────────────────────────┐      ┌────────────────────────┐      ┌────────────────────────┐      ┌────────────────────────┐
│  PASO 1: P0-03         │ ──►  │  PASO 2: P0-01         │ ──►  │  PASO 3: P0-02         │ ──►  │  PASO 4: P0-04         │
│  WhatsApp Deep-Link    │      │  Curriculum en UI      │      │  Alerta Multi-Factor   │      │  Automation Hub        │
│  (Fricción Cero)       │      │  (Valor Pedagógico)    │      │  (Acompañamiento)      │      │  (Exposición Runtime)  │
└────────────────────────┘      └────────────────────────┘      └────────────────────────┘      └────────────────────────┘
```

1. **Semana 1 / Paso 1 — P0-03 (WhatsApp Deep-Link)**:
   - *Por qué primero*: Es la intervención con menor riesgo (toca solo el wizard de mensajes), no requiere tablas nuevas y entrega satisfacción inmediata al docente ("ahora puedo mandar el mensaje al apoderado en 1 clic").
2. **Semana 1-2 / Paso 2 — P0-01 (Curriculum Engine → UI)**:
   - *Por qué segundo*: Conecta el corazón pedagógico de Profe A+. Al planificar el mes o armar una prueba, el docente experimenta la base de datos oficial de OAs de Chile, diferenciándose de ChatGPT.
3. **Semana 2 / Paso 3 — P0-02 (Early Warning Multi-Factor)**:
   - *Por qué tercero*: Aprovecha los datos ya existentes de evaluaciones y notas para transformar las alertas en un panel de acompañamiento formativo profesional.
4. **Semana 3 / Paso 4 — P0-04 (Automation Hub Mínimo)**:
   - *Por qué al final*: Expone el catálogo de 29 flujos una vez que los módulos individuales (planificación, notas, mensajes) ya están pulidos y conectados.
