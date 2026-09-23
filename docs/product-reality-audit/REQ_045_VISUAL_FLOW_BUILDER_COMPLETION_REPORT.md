# PROFE A+ — REQ-045 VISUAL FLOW BUILDER COMPLETION & CERTIFICATION REPORT

- **Requisito**: `REQ-045 — Flow Builder Visual Drag-and-Drop Canvas / Sequence Editor`
- **Fecha**: 22 de Septiembre de 2026
- **Decisión del Owner**: `REQ_045=IN_SCOPE_IMPLEMENT_NOW` (Implementación inmediata del último gap técnico docente para posterior iteración ergonómica).
- **Orientación de Producto**: `PRODUCT_ORIENTATION=TEACHER_ONLY`
- **Versión Canónica de Referencia**: Prompt Maestro `v18` (§127–§128, §136)
- **Implementación de Canvas**: `FLOW_CANVAS_IMPLEMENTATION=native` (Lienzo interactivo nativo accesible en SVG + HTML/React; sin dependencias externas pesadas ni riesgo de incompatibilidad React 19).
- **Persistencia**: `CUSTOM_FLOW_PERSISTENCE=native_supabase_jsonb` (`canvas_layout` en `automation_definitions` y `automation_definition_versions`).
- **Clasificación Final de Realidad**: `REQ_045_FINAL_REALITY_CLASS=E2E_USER_READY`
- **Estado Técnico del Producto Docente**: `TEACHER_PRODUCT_TECHNICALLY_COMPLETE=true` (`TECHNICAL_GAPS=0`)

---

## 1. CONTRATO ORIGINAL (§127–§128 v18)

Prompt Maestro v18 estipulaba:
- **§127 (Flow Builder UX)**: Flujo de creación de automatizaciones docentes guiado en 5 pasos:
  1. Nombre del flujo
  2. Selección de Trigger
  3. Adición de pasos (Acción, Condición, Espera)
  4. Configuración de cada paso
  5. Guardar como borrador o Activar.
- **§128 (Flow Builder Architecture)**: Lienzo visual de composición que interactúa directamente con el motor de automatizaciones existente (`AE1-P0`), preservando los registries canónicos de triggers y acciones y garantizando que toda automatización respete la política de aprobación humana y safe-off.

---

## 2. PRINCIPIO ARQUITECTÓNICO Y REUTILIZACIÓN

Se cumplió estrictamente la directiva de **NO crear un segundo motor de ejecución**:
1. **Reutilización del Motor AE1-P0**: Las definiciones creadas o editadas en el Flow Builder se compilan a los contratos canónicos de base de datos (`trigger`, `condition_tree`, `action_steps`, `approval_preference`).
2. **Reutilización de Registries**: Las acciones disponibles provienen de los tipos ejecutables canónicos (`task.create_teacher_task`, `alert.create_teacher_alert`, `communication.draft_guardian_message`, `reinforcement.draft_exercises`, `test_prep.generate_formative_quiz`).
3. **Reutilización de Plantillas (Template-to-Custom Flow)**: Las 29 plantillas pedagógicas existentes (12 Mandatorias `MF01–MF12`, 14 Investigación `RF01–RF14` [8 default + 6 personalizables], y 3 Hero Flows `HERO01–HERO03`) se pueden abrir en el Flow Builder con un solo clic ("Personalizar") para servir de base a nuevos flujos personalizados. Cero distorsión documental: no existe clasificación espuria `RF01–RF17`, sino exactamente 14 RF y 3 HERO.
4. **Validación Dual (Client & Server)**: El grafo visual se valida en tiempo real en la UI (`validateFlowBuilderGraph`) y se verifica de forma estricta e idéntica en el backend (`saveCustomFlowAction` y `validate_automation_contracts` en PostgreSQL).

---

## 3. ARQUITECTURA DE UI Y COMPONENTIZACIÓN

La interfaz fue diseñada con alta modularidad para permitir que otro desarrollador refine la ergonomía y lenguaje pedagógico sin alterar la arquitectura de datos:

- `FlowBuilderModal`: Diálogo orquestador que gestiona carga, guardado de borradores, activación atómica y estado del grafo.
- `FlowBuilderToolbar`: Barra superior con edición de título, descripción pedagógica, badge de diagnóstico en vivo, guardado y activación/pausa.
- `FlowBuilderCanvas`: Lienzo SVG + HTML nativo con renderizado de secuencias verticales, conectores dinámicos, botones accesibles de inserción y reordenamiento.
- `FlowBuilderNode`: Contenedor de nodo accesible con foco de teclado, orden de ejecución y eliminación.
- `TriggerNode`: Visualización docente del evento gatillador.
- `ConditionNode`: Visualización de reglas de filtrado (operador y valor de umbral).
- `ActionNode`: Visualización de la acción docente con badges de Aprobación Humana, Safe-Off y Contrato.
- `FlowNodePalette`: Diálogo de selección de pasos categorizados (Alertas, Tareas, Comunicaciones, Pedagogía).
- `FlowNodeInspector`: Panel lateral desplegable para configurar triggers, condiciones y mappings de acciones sin tocar JSON.
- `FlowValidationPanel`: Badge y panel de diagnóstico que previene la activación de flujos incompletos o desconectados.

---

## 4. PERSISTENCIA Y MIGRACIONES APPEND-ONLY

- **Migración creada**: `supabase/migrations/20260922210000_req045_custom_flow_canvas_layout.sql`
- **Total de migraciones**: 90/90.
- **Validación limpia**: `npx supabase db reset` ejecutado con éxito total aplicando las 90 migraciones desde cero.
- **Roundtrip visual sin pérdidas**: Las posiciones `{ x, y }`, etiquetas docentes y orden de pasos se almacenan en `canvas_layout JSONB`. Si un flujo fue creado externamente, el servicio sintetiza automáticamente un layout visual válido.
- **Aislamiento Multi-Tenant (RLS)**: Las tablas `automation_definitions` y `automation_definition_versions` imponen `teacher_id = auth.uid()`. El acceso o modificación de un flujo ajeno falla cerrado tanto a nivel RLS como en el servicio.

---

## 5. CAPACIDADES SOPORTADAS

### Nodos Soportados (`SUPPORTED_NODE_TYPES`):
- `trigger`: Evento disparador del flujo (exactamente 1 por flujo).
- `condition`: Regla de filtrado o umbral pedagógico (Leaf o Group).
- `action`: Paso de acción automatizada respaldado por el Action Registry.

### Triggers Soportados (`SUPPORTED_TRIGGER_TYPES`):
- `DOMAIN_EVENT`:
  - `assessment.graded` (Cuando se califica una evaluación)
  - `student.absence_streak` (Cuando un alumno acumula inasistencias)
  - `student.consecutive_low_scores` (Cuando hay notas bajas consecutivas)
  - `planning.month_started` (Al inicio de un nuevo mes lectivo)
- `SCHEDULE`: Planificación periódica (cron docente seguro).
- `STATE_CHANGE`: Cambios de estado en entidades escolares.
- `MANUAL`: Ejecución a pedido del docente.

### Acciones Disponibles (`SUPPORTED_ACTIONS`):
- `task.create_teacher_task` (Ejecutable)
- `alert.create_teacher_alert` (Ejecutable)
- `communication.draft_guardian_message` (Ejecutable — Safe-Off)
- `reinforcement.draft_exercises` (Ejecutable — Safe-Off)
- `test_prep.generate_formative_quiz` (Ejecutable — Safe-Off)
- Acciones en modo `CONTRACT_ONLY` identificadas claramente con badge explicativo para evitar confusiones de ejecución.

---

## 6. GUARDRAILS, APROBACIONES Y SAFE-OFF

1. **Aprobación Docente Obligatoria (`ALWAYS_HUMAN_APPROVAL`)**:
   - Todo flujo visual nace con `ALWAYS_HUMAN_APPROVAL` por defecto.
   - Cualquier acción comunicacional o pedagógica genera una tarjeta de aprobación pendiente en la pestaña "Aprobaciones" del Hub; jamás se despacha directamente.
2. **Safe-Off Total**:
   - Cero emails reales por SMTP sin control.
   - Cero WhatsApp API directa sin revisión y confirmación docente.
   - Cero pagos o transacciones monetarias en runtime.
3. **Bloqueo de Código Arbitrario**:
   - Prohibido JavaScript, SQL, `eval`, o HTTP arbitrario.
   - El docente solo compone bloques validados contra los registries canónicos.
4. **Bloqueo Server-Side de Activación Inválida**:
   - Flujos con 0 acciones, acciones no ejecutables, nodos huérfanos o ciclos son rechazados tanto en el cliente como por el servidor (`validateFlowBuilderGraph` y trigger PostgreSQL).

---

## 7. MATRIZ DE CERTIFICACIÓN Y EVIDENCIA FÍSICA

| Nivel de Prueba | Suite | Resultado | Cobertura / Casos Clave |
| :--- | :--- | :---: | :--- |
| **Unit Tests** | `tests/unit/flow-builder-validator.test.ts` | 11/11 PASS | Detección de ciclos, nodos huérfanos, triggers múltiples/ausentes, acciones no ejecutables, condiciones incompletas. |
| **Unit Tests** | `tests/unit/flow-builder-service.test.ts` | 5/5 PASS | Conversión bidireccional grafo <-> contratos, roundtrip visual, fallback synthesis, clonación de plantillas. |
| **Unit Tests** | `tests/unit/automation-catalog.test.ts` | 6/6 PASS | Preservación de las 29 plantillas canónicas del catálogo. |
| **Real PostgreSQL** | `tests/integration/req-045-visual-flow-builder-real-db.test.ts` | 9/9 PASS | Persistencia DRAFT, roundtrip `_canvas_layout`, versionado atómico, activación/bloqueo, RLS multi-tenant cruzado, runtime outbox real con creación de tarea, clonación exhaustiva de 29 plantillas (12 MF + 14 RF + 3 HERO). |
| **Playwright E2E** | `tests/e2e/req-045-visual-flow-builder.spec.ts` | 2/2 PASS | 1. Flujo primario: crear custom flow, nombrar, agregar paso, guardar borrador, recargar página, persistencia, editar en builder, activar, pausar. <br> 2. Flujo negativo: flujo incompleto bloquea botón de activación y muestra badge diagnóstico. |
| **Regression E2E** | `tests/e2e/p0-04-automation-hub.spec.ts` | 8/8 PASS | No-regresión en catálogo de 29 plantillas, aprobaciones HITL, historial, pausas y vista mobile. |
| **Global Real-DB** | `npm run test:real-db` | 32/32 PASS (307 tests) | Suite completa de base de datos real con reset canónico. |
| **Global Unit/Integ** | `npm run test:local` | 241/241 PASS (2457 tests) | Suite local completa 100% verde sin regresiones. |
| **TypeScript** | `npx tsc --noEmit` | PASS (0 errores) | Cero errores de tipado en todo el workspace. |
| **Lint Ratchet** | `npm run lint:ratchet` | PASS (0 errores) | 0 errores, 391 warnings (bajo el baseline histórico de 825). |
| **Production Build** | `npm run build` | PASS (54 rutas) | Compilación Next.js con Turbopack exitosa. |
| **RLS Census** | `scratch/rls-census.js` | PASS (102/102) | 100% de tablas públicas protegidas por RLS. |

---

## 8. ÁREAS INTENCIONALMENTE RESERVADAS PARA FUTURA REFINACIÓN DE UX

Tal como indicó el owner, un desarrollador compañero revisará la experiencia de usuario posterior. Las áreas aisladas modularmente para esa iteración son:
1. **Lienzo libre estilo n8n con drag multidimensional**: La versión actual usa un layout secuencial vertical con SVG reactivo que cubre de forma limpia y robusta todos los casos de uso docentes sin librerías externas.
2. **Plantillas visuales pre-dibujadas en canvas**: La clonación de templates carga los nodos y condiciones directamente en el builder; se pueden incorporar diagramas más elaborados en futuras versiones.
3. **Onboarding interactivo guiado**: Tooltips y walkthrough docente paso a paso.

---

## 9. CONCLUSIÓN Y ESTADO FINAL DE COMPLETITUD

Con la implementación, verificación en base de datos real y certificación E2E en navegador de `REQ-045`:
- `REQ-045` queda certificado en estado **`E2E_USER_READY`**.
- El número de brechas técnicas pendientes del producto docente es **`TECHNICAL_GAPS=0`**.
- El producto docente de PROFE A+ queda formalmente clasificado como **`TEACHER_PRODUCT_TECHNICALLY_COMPLETE=true`**.
