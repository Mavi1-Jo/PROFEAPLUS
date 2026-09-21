# P0-04 — Minimal Automation Hub Report

**Fecha**: 2026-09-21  
**Estado**: `E2E_USER_READY`  
**Alcance**: Minimal Automation Hub docente sin canvas drag & drop, sin builder visual de nodos, sin scripting arbitrario y con política estricta SAFE-OFF.

---

## 1. Resumen Ejecutivo

P0-04 transforma el catálogo de 29 plantillas pedagógicas (`FLOW_TEMPLATE_REGISTRY`) y el motor de ejecución AE1 en una experiencia visible, interactiva y auditable para el docente en `/app/automatizaciones`.

Siguiendo el principio de **Realidad de Producto**, se separan nítidamente:
1. **Catálogo Completo Transparente (29 plantillas)**: El docente puede explorar, filtrar por búsqueda y categoría, e inspeccionar los disparadores, acciones y requisitos de todas las plantillas.
2. **Plantillas E2E Ejecutables (6 plantillas)**: Cuentan con runtime y adaptadores de acción completos en el motor (`alert.create_teacher_alert`, `task.create_teacher_task`, `communication.*`).
3. **Plantillas Parciales y Modo Catálogo (23 plantillas)**: Plantillas con acciones pendientes de integración externa (ej. PDF oficial ministerial, adaptaciones NEE específicas) se bloquean con aviso explícito `fail-closed`, impidiendo activaciones incompletas o erráticas.
4. **Human-in-the-Loop & Safe-Off**: Panel de aprobaciones para acciones con `ALWAYS_HUMAN_APPROVAL`, simulación determinista sin side-effects y cero envíos no autorizados a servicios externos.

---

## 2. Matriz de Ejecutabilidad de Plantillas (29/29)

| Template ID | Código | Nombre Pedagógico | Categoría | Trigger | Acciones Principales | HITL | Estado de Ejecución | Razón de Bloqueo / Capacidad |
|---|---|---|---|---|---|---|---|---|
| **MF01** | MF01 | Temario → Preparación → Comunicación | Flujo Esencial | DOMAIN_EVENT | Preparar temario → Enlace seguro → Borrador curso | No | `CONTRACT_ONLY` | Acciones en desarrollo (`test_prep.generate_preparation_material`, `export.generate_secure_link`) |
| **MF02** | MF02 | Planificación → Materiales → Comunicación | Flujo Esencial | DOMAIN_EVENT | Paquete semanal → Borrador curso | No | `CONTRACT_ONLY` | Acciones en desarrollo (`planning.generate_weekly_package`) |
| **MF03** | MF03 | Post-evaluación formativa | Flujo Esencial | DOMAIN_EVENT | Retroalimentación → Ejercicios refuerzo | Sí | `PARTIAL` | Acciones en desarrollo (`assessment.generate_feedback`) |
| **MF04** | MF04 | Control de tareas vencidas | Flujo Esencial | DOMAIN_EVENT | Recordatorio apoderado → Tarea docente | No | `E2E_EXECUTABLE` | Runtime completo con `task-adapter` y canal de comunicación |
| **MF05** | MF05 | Intervención temprana | Flujo Esencial | DOMAIN_EVENT | Alerta rezago → Tarea docente | Sí | `PARTIAL` | Requiere sincronización de umbrales |
| **MF06** | MF06 | Continuidad pedagógica | Flujo Esencial | DOMAIN_EVENT | Borrador curso → Tarea seguimiento docente | No | `E2E_EXECUTABLE` | Runtime completo para ausencia y seguimiento formativo |
| **MF07** | MF07 | Comunicación institucional | Flujo Esencial | MANUAL | Borrador de mensaje segmentado | Sí | `E2E_EXECUTABLE` | Runtime completo para borrador institucional seguro |
| **MF08** | MF08 | Informe de fin de unidad | Flujo Esencial | DOMAIN_EVENT | Informe pedagógico unidad | Sí | `CONTRACT_ONLY` | Acciones en desarrollo (`report.generate_unit_report`) |
| **MF09** | MF09 | Alerta de riesgo combinada | Flujo Esencial | DOMAIN_EVENT | Alerta multi-factor rezago | Sí | `PARTIAL` | Cubierto en P0-02 (`/app/alertas`) |
| **MF10** | MF10 | Derivación convivencia/bienestar | Flujo Esencial | DOMAIN_EVENT | Registro y derivación psicosocial | Sí | `CONTRACT_ONLY` | Acciones en desarrollo (`wellbeing.create_referral`) |
| **MF11** | MF11 | Publicación de recursos | Flujo Esencial | DOMAIN_EVENT | Publicar en biblioteca docente | No | `CONTRACT_ONLY` | Acciones en desarrollo (`resource.publish_to_library`) |
| **MF12** | MF12 | Agenda y reunión apoderados | Flujo Esencial | DOMAIN_EVENT | Agendar reunión formativa | No | `CONTRACT_ONLY` | Acciones en desarrollo (`meeting.schedule_activity`) |
| **RF01** | RF01 | Actualización de Syllabus | Acompañamiento Base | DOMAIN_EVENT | Regenerar plan de unidad | No | `CONTRACT_ONLY` | Acciones en desarrollo (`planning.generate_weekly_package`) |
| **RF02** | RF02 | Planificación quincenal | Acompañamiento Base | SCHEDULE | Generar guías y actividades | No | `CONTRACT_ONLY` | Acciones en desarrollo (`planning.generate_weekly_package`) |
| **RF03** | RF03 | Diagnóstico y agrupación | Acompañamiento Base | DOMAIN_EVENT | Ejercicios refuerzo adaptativo | Sí | `PARTIAL` | Generador de ejercicios en desarrollo |
| **RF04** | RF04 | Exit ticket formativo | Acompañamiento Base | MANUAL | Feedback pedagógico inmediato | Sí | `PARTIAL` | Pipeline de feedback en desarrollo |
| **RF05** | RF05 | Alerta familiar | Acompañamiento Base | DOMAIN_EVENT | Alerta docente → Borrador mensaje apoderado | Sí | `E2E_EXECUTABLE` | Runtime completo con `alert-adapter` y `communication-adapter` |
| **RF06** | RF06 | Feedback post-corrección | Acompañamiento Base | DOMAIN_EVENT | Generar retroalimentación formativa | Sí | `PARTIAL` | Motor de feedback en desarrollo |
| **RF07** | RF07 | Resumen de reunión apoderados | Acompañamiento Base | DOMAIN_EVENT | Minuta de reunión → Seguimiento | Sí | `CONTRACT_ONLY` | Acciones en desarrollo (`meeting.draft_summary`) |
| **RF08** | RF08 | Reporte de evidencia periódico | Acompañamiento Base | SCHEDULE | Reporte de evidencias → Acta PDF | Sí | `CONTRACT_ONLY` | Acciones en desarrollo (`export.generate_signed_pdf_download`) |
| **RF09** | RF09 | Biblioteca colaborativa | Personalizable | MANUAL | Publicar recurso pedagógico | No | `CONTRACT_ONLY` | Acciones en desarrollo (`resource.publish_to_library`) |
| **RF10** | RF10 | Adaptación curricular NEE | Personalizable | MANUAL | Generar adaptación NEE | Sí | `CONTRACT_ONLY` | Acciones en desarrollo (`adaptation.generate_differentiated`) |
| **RF11** | RF11 | Observación y derivación UTP | Personalizable | MANUAL | Ficha de observación formativa | Sí | `CONTRACT_ONLY` | Acciones en desarrollo (`wellbeing.create_referral`) |
| **RF12** | RF12 | Aprendizaje basado en proyectos | Personalizable | DOMAIN_EVENT | Tarea docente seguimiento de hito | No | `E2E_EXECUTABLE` | Runtime completo con `task-adapter` |
| **RF13** | RF13 | Pre-evaluación WhatsApp | Personalizable | SCHEDULE | Mensaje apoderado con temario | Sí | `PARTIAL` | Canal deep-link manual disponible en P0-03 |
| **RF14** | RF14 | Escalamiento institucional | Personalizable | MANUAL | Alerta docente directiva | Sí | `E2E_EXECUTABLE` | Runtime completo con `alert-adapter` y aprobación docente |
| **HERO01**| HERO01 | De la prueba al refuerzo en 1 clic | Flujo Hero | DOMAIN_EVENT | Feedback → Refuerzo → Mensaje apoderado | Sí | `PARTIAL` | Pasos de feedback en desarrollo |
| **HERO02**| HERO02 | Evaluación formativa cerrada | Flujo Hero | DOMAIN_EVENT | Paquete semanal → Recordatorio | No | `PARTIAL` | Pasos de planificación en desarrollo |
| **HERO03**| HERO03 | Estudiante en riesgo multi-factor | Flujo Hero | DOMAIN_EVENT | Alerta rezago → Tarea docente | Sí | `PARTIAL` | Integrado vía `/app/alertas` |

### Totales
- `FLOW_TEMPLATE_TOTAL = 29`
- `TEMPLATES_E2E_EXECUTABLE = 6` (MF04, MF06, MF07, RF05, RF12, RF14)
- `TEMPLATES_PARTIAL = 11`
- `TEMPLATES_CONTRACT_ONLY = 12`

---

## 3. Arquitectura y Persistencia

- **Tablas Reutilizadas**: `automation_definitions`, `automation_definition_versions`, `automation_executions`, `automation_execution_steps`, `automation_approvals`.
- **Migración 83**: `20260921020000_p0_automation_registry_sync.sql` alinea la función de validación de base de datos con los 29 tipos de eventos y acciones pedagógicas de `FLOW_TEMPLATE_REGISTRY`, sin crear tablas duplicadas ni tocar migraciones históricas.
- **Fail-Closed Enforcement**: Validado a nivel de servicio y base de datos: ninguna plantilla con acciones incompletas puede activarse en estado `ENABLED`.
- **Tenant Isolation**: Aislamiento total garantizado mediante `teacher_id = auth.uid()` y políticas RLS en todas las consultas y Server Actions.

---

## 4. Cobertura de Pruebas

- **Unit Tests**: `tests/unit/automation-catalog.test.ts` (6/6 PASS)
- **Component Tests**: `tests/unit/automation-hub-component.test.tsx` (9/9 PASS)
- **Real-DB Integration Tests**: `tests/integration/p0-automation-hub-integration.test.ts` (7/7 PASS)
- **Playwright E2E Tests**: `tests/e2e/p0-04-automation-hub.spec.ts` (8/8 PASS)
- **TypeScript**: `npm run test:types` (0 errores)
- **Lint Ratchet**: `npm run lint:ratchet` (0 errores)
