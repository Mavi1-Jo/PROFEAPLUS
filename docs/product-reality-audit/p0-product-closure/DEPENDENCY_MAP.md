# PROFE A+ — Mapa de Dependencias e Integración P0

**Fase**: `P0_PRODUCT_CLOSURE_PLANNING`  
**Objetivo**: Mapear físicamente las dependencias internas de datos, componentes reutilizados vs nuevos, límites externos de integración y arquitectura de degradación elegante (fail-soft).

---

## 1. Topología de Datos y Flujo Entre Módulos

El valor para el docente se desbloquea conectando las entidades existentes en un flujo continuo y coherente:

```mermaid
graph TD
    subgraph Core ["1. Núcleo Escolar"]
        Course["Cursos (courses)"] --> Student["Estudiantes (students)"]
    end

    subgraph Pedagogy ["2. Pedagogía Oficial"]
        Curriculum["Curriculum Engine (CANONICAL_BASELINE_OAS)"] --> MonthlyPlan["Planificación Mensual (monthly_plans)"]
        MonthlyPlan --> WeeklyPlan["Semanas Planificadas (monthly_plan_weeks)"]
        WeeklyPlan --> TestPrep["Preparación de Pruebas (test_prep_questions)"]
        Curriculum -.->|P0-01 OaPicker| TestPrep
    end

    subgraph Evaluation ["3. Evaluación y Notas"]
        TestPrep --> Rubric["Rúbricas Analíticas (rubrics)"]
        Rubric --> GradingRecord["Corrección Asistida (grading_records)"]
        GradingRecord --> Gradebook["Libro de Clases (gradebook_entries)"]
    end

    subgraph AlertsSupport ["4. Acompañamiento Formativo"]
        Gradebook --> EarlyWarning["Motor Multi-Factor (early-warning-service.ts)"]
        Student -.->|Asistencia / Notas| EarlyWarning
        EarlyWarning -->|P0-02 Score Compuesto| Alerts["Alertas Explicadas (alerts)"]
        Alerts --> ActionPending["Acciones / Pendientes (tasks)"]
    end

    subgraph Communication ["5. Vinculación Familia"]
        ActionPending --> MessageWizard["Redactor Empático (message-wizard.tsx)"]
        MessageWizard -->|P0-03 Sanitización + wa.me| WhatsApp["WhatsApp Deep-Link Directo"]
        WhatsApp --> AuditPayload["Registro de Auditoría (messages.payload)"]
    end

    subgraph AutomationHub ["6. Orquestación Normativa"]
        TemplateRegistry["Flow Template Registry (29 flujos)"] -->|P0-04 Catálogo UI| AutomationCatalog["Galería de Automatizaciones (/app/automatizaciones)"]
        AutomationCatalog --> Definitions["Definiciones Activas (automation_definitions)"]
        Definitions --> OutboxProcessor["Outbox Processor / Dry-Run"]
    end
```

---

## 2. Límites Externos de Integración (External Boundaries)

Para mantener el principio de **cero costo extra, cero fricción y máxima privacidad**, los límites externos se definen con rigor:

| Límite / Proveedor | Política P0 | Justificación Técnica | Alternativa / Fallback |
| :--- | :--- | :--- | :--- |
| **WhatsApp / Meta Cloud API** | **ESTRICTAMENTE DIFERIDO (NO en P0)** | Evita costos por conversación ($0.03-$0.08 USD/plantilla), proceso de verificación empresarial en Meta Business Manager y rechazos de plantillas. | Enlace directo seguro `https://wa.me/{phone}?text={encoded}` ejecutado 100% en el cliente del docente. Fallback: "Copiar al portapapeles". |
| **Inferencia IA (Gemini / Claude)** | **REUTILIZAR RUNTIME EXISTENTE** | Ya está integrado con `ai-orchestrator` y LangGraph, controlado por cuotas y caché. | Sugerencia borrador; aprobación obligatoria del docente antes de persistir (`Human-in-the-loop`). |
| **MercadoPago API** | **SOLO LOCAL / STAGING SANDBOX** | Producción bloqueada según directriz canónica del proyecto hasta autorización explícita. | Muestra planes Gratis y Profe A+ USD 22/mes sin pasarela de cobro real activa. |
| **Almacenamiento (Supabase Storage)** | **C06 EPHEMERAL** | Las fotos o archivos adjuntos para corrección no persisten indefinidamente; minimización de PII de menores. | Retención temporal y borrado tras procesamiento. |
| **Bases Curriculares Oficiales** | **OFFLINE CANONICAL BUNDLE** | Los OAs oficiales no dependen de llamadas HTTP a APIs ministeriales externas (que frecuentemente se caen o carecen de SLA). | Base estática en `curriculum-engine-service.ts` con cobertura de Chile (MINEDUC) lista para ampliar a otros países. |

---

## 3. Matriz de Reutilización de Componentes (Reused vs New)

| Workstream | Componentes Reutilizados (Existentes) | Nuevos Componentes (UI / Wrappers Ligeros) | % Reutilización |
| :--- | :--- | :--- | :---: |
| **P0-01** (Curriculum → UI) | - `src/lib/curriculum/curriculum-engine-service.ts` (`CANONICAL_BASELINE_OAS`, `getObjectivesByLevelAndSubject`)<br>- `src/components/monthly-planning/monthly-plan-wizard.tsx`<br>- `src/components/test-prep/test-prep-wizard.tsx` | - `src/app/actions/curriculum.ts` (Server Action)<br>- `src/components/curriculum/curriculum-oa-picker.tsx` (Componente UI) | **85%** |
| **P0-02** (Early Warning → UI) | - `src/lib/early-warning/early-warning-service.ts` (`computeCompositeRiskScore`, reglas de ponderación)<br>- `src/app/actions/alerts.ts`<br>- Tabla `alerts` (campo `recommended_action` y payload) | - `src/components/alerts/composite-risk-card.tsx`<br>- Modal de explicación formativa no estigmatizante | **88%** |
| **P0-03** (WhatsApp Deep-Link) | - `src/lib/communications/communication-hub-service.ts`<br>- `src/components/messages/message-wizard.tsx`<br>- Tabla `messages` y schema de auditoría | - `src/lib/communications/phone-utils.ts` (sanitizador telefónico)<br>- `src/components/messages/whatsapp-deeplink-button.tsx` | **90%** |
| **P0-04** (Automation Hub) | - `src/lib/automation/flow-template-registry.ts` (29 flujos)<br>- `src/lib/automation/capability-registry.ts`<br>- `src/lib/automation/action-registry.ts`<br>- `src/lib/automation/outbox-processor.ts`<br>- Tablas `automation_definitions`, `automation_executions` | - `src/app/app/automatizaciones/page.tsx`<br>- `src/components/automation/automation-card.tsx`<br>- `src/components/automation/automation-detail-modal.tsx` | **89%** |
| **Total Global P0** | **14 módulos y servicios certificados reutilizados** | **8 componentes UI y wrappers ligeros** | **~88%** |

---

## 4. Orden Topológico de Dependencias y Requisitos Previos

```text
Nivel 0 (Sin dependencias previas):
  └── P0-03: WhatsApp Deep-Link
        Prerrequisito: Componente message-wizard.tsx existente y tabla messages.
        Bloquea a: Ninguno. Desbloquea: Caso de Uso Killer 3.

Nivel 1 (Dependencias de Core Escolar):
  └── P0-01: Curriculum Engine → UI
        Prerrequisito: Dataset CANONICAL_BASELINE_OAS existente.
        Bloquea a: Pruebas conectadas a planificación. Desbloquea: Caso de Uso Killer 1.

Nivel 2 (Dependencias de Notas y Asistencia):
  └── P0-02: Early Warning Multi-Factor
        Prerrequisito: Datos en gradebook_entries o evaluations para alimentar el score compuesto.
        Bloquea a: Flujo integrado de alertas. Desbloquea: Caso de Uso Killer 2 y 3.

Nivel 3 (Dependencias de Orquestación Superior):
  └── P0-04: Automation Hub Mínimo
        Prerrequisito: Módulos individuales operativos para poder simular y orquestar flujos cruzados.
        Bloquea a: Automatizaciones autónomas R0-R3.
```

---

## 5. Dominios de Falla y Degradación Elegante (Fail-Soft Architecture)

| Escenario de Falla | Dominio Afectado | Comportamiento Fail-Soft (Degradación Segura) |
| :--- | :--- | :--- |
| **OA no encontrado en base oficial** (asignatura electiva o país no listado) | P0-01 (Curriculum) | El componente activa automáticamente el modo *"Entrada manual libre"*. El docente redacta su objetivo sin interrupción ni pérdida de formulario. |
| **Datos insuficientes para score compuesto** (alumno nuevo sin historial de notas o asistencia) | P0-02 (Alertas) | El motor omite el score multi-factor y muestra la alerta atómica individual con badge informativo: *"Se requieren al menos 2 evaluaciones para calcular riesgo compuesto"*. |
| **Número telefónico de apoderado no registrado o inválido** | P0-03 (WhatsApp) | El botón WhatsApp solicita el número en un diálogo ligero de 1 campo. Si no se cuenta con el número, el botón *"Copiar al portapapeles"* permanece disponible como fallback garantizado. |
| **Bloqueador de ventanas emergentes (Pop-up Blocker)** | P0-03 (WhatsApp) | Si `window.open` es bloqueado por el navegador, se despliega un enlace directo clickeable en pantalla: *"Haz clic aquí si WhatsApp no se abrió automáticamente"*. |
| **Error en simulación dry-run de automatización** | P0-04 (Automation Hub) | El modal de detalle captura la excepción y muestra: *"No se pudo previsualizar la ejecución debido a parámetros incompletos en el curso"*, manteniendo el estado pausado sin afectar operaciones reales. |

---

## 6. Verificación de Invariantes de Seguridad y RLS

1. **Aislamiento Multi-Tenant**: Ninguna Server Action o consulta creada en P0 omite el filtro de `workspace_id` / `teacher_id` resuelto desde la sesión autenticada de Supabase Auth.
2. **Minimización de PII en URLs**: El parámetro `text` de la URL `wa.me` jamás incluye RUT, cédula de identidad, diagnósticos clínicos ni observaciones confidenciales.
3. **Persistencia PII-Safe**: En la tabla `messages.payload`, los números telefónicos se almacenan siempre enmascarados (`+569****1234`) para preservar la privacidad en caso de auditorías visuales compartidas.
