# PROFE A+ — Reporte de Cierre y Certificación P0-02 (Early Warning Multi-Factor → `/app/alertas`)

**Fecha**: 2026-09-21  
**Estado**: `CERTIFIED_E2E_USER_READY`  
**Objetivo**: Conectar el motor de Early Warning multi-factor existente con la experiencia real del docente en `/app/alertas`, de forma explicable, conservadora y directamente accionable, bajo el Principio de No Estigmatización y previniendo la fatiga por alertas.

---

## 1. Preimplementation Reality Check

| Indicador | Valor Físico Auditado | Notas de Verificación |
| :--- | :--- | :--- |
| `P0_02_PRECHECK` | **PASS** | Inspección física completa de base de datos, Server Actions, tipos y UI |
| `CURRENT_ALERT_UI_SOURCE` | `public.alerts` | `/app/alertas` vía `getAlertsService` / `getAlerts` |
| `EARLY_WARNING_INPUT_SOURCES` | `['gradebook_entries', 'evaluation_students', 'teacher_tasks']` | Fuentes reales existentes: calificaciones e insuficiencias (<4.0), inasistencias en evaluaciones y tareas abiertas. *(Nota: no existen tablas de conducta/disciplina)* |
| `CURRENT_SCORING_FUNCTION` | `computeCompositeRiskScore` | Ponderación determinista de factores en `early-warning-service.ts` |
| `MIN_FACTORS_REQUIRED` | **2** | Invariante §180: mínimo 2 fuentes independientes adversas para gatillar alerta multi-factor |
| `SINGLE_FACTOR_BEHAVIOR` | `CONSERVATIVE_DEGRADATION_NO_ALERT` | Un único dato adverso (nota baja aislada o inasistencia única) no genera alerta multi-factor |
| `CURRENT_EXPLAINABILITY` | **PASS** | Factores observables desglosados en UI (`[data-testid="alert-factors-..."]`) con origen y detalle |
| `CURRENT_ACTIONABILITY` | **PASS** | Acciones en 1 clic: Crear pendiente (`teacher_tasks`), Preparar comunicación (WhatsApp deep-link), Resolver y Descartar |
| `CURRENT_PERSISTENCE` | `DATABASE_INSTANCE_AND_HUMAN_STATE` | Persistencia en `public.alerts` con metadata JSONB estructurada y deduplicación |
| `P0_02_MIGRATION_REQUIRED` | **true** | Migración `20260921010000_p0_multifactor_alerts.sql` para añadir `'multi_factor_risk'` a `alerts_alert_type_check` y `'multi_factor_followup'` a `teacher_tasks_task_type_check` |
| `CURRENT_MIGRATION_COUNT` | **82** | 82 migraciones aplicadas limpiamente en `supabase db reset --local` |

---

## 2. Principio de No Estigmatización

1. **Lenguaje Neutral y Formativo**:
   - Se prohíben estrictamente términos clínicos, diagnósticos o estigmatizantes ("alumno problema", "riesgo inevitable", "fracaso", "incapaz").
   - El sistema se expresa en términos de: *señales*, *factores observables*, *acompañamiento pedagógico*, *necesidad de seguimiento* y *acciones sugeridas*.
2. **Niveles de Atención Descriptivos**:
   - `Prioritario` (score >= 75)
   - `Atención` (score >= 50)
   - `Seguimiento` (score < 50)
3. **El score numérico es secundario**: La interfaz prioriza la comprensión humana de las causas por sobre números brutos o porcentajes ficticios de deserción.

---

## 3. Control de Fatiga y Deduplicación

- **Clave Canónica de Deduplicación**:
  `dedupe_key = "multi_factor_risk:${student.id}:${student.course_id}"`
- **Signal > Noise**: Un estudiante tiene a lo sumo una alerta multi-factor activa a la vez, evitando spam de 30 alertas sobre un mismo caso.
- **Auto-Resolución**: Cuando las señales del estudiante mejoran (ej. promedio asciende a nivel suficiente y las inasistencias cesan), la alerta activa se marca automáticamente como resuelta.

---

## 4. Conexión con Killer Use Case & P0-03 (WhatsApp)

Cadena de valor completada para el caso **Escudo de Acompañamiento Escolar**:
```
Señales Reales (Notas + Asistencia)
  ↓
Alerta Explicable (/app/alertas)
  ↓
Decisión Docente
  ├── [Crear pendiente] → Registro en teacher_tasks
  └── [Preparar comunicación] → Message Wizard con alumno/curso preseleccionados
        ↓
      Borrador editable con IA segura
        ↓
      Modal de confirmación y vista previa de destinatario
        ↓
      WhatsApp Deep-Link (https://wa.me/...)
```

---

## 5. Matriz de Pruebas y Certificación E2E

### Pruebas Unitarias y de Componentes
- `tests/unit/early-warning.test.ts`: 5/5 PASS (ponderación, degradación conservadora, normalización).
- `tests/unit/early-warning-evaluator.test.ts`: 2/2 PASS (gating multi-factor, extracción de señales, metadata de explicabilidad).
- `tests/unit/alerts-multi-factor-component.test.tsx`: 4/4 PASS (render de factores, insignias no estigmatizantes, acciones docentes).

### Pruebas de Integración Real-DB
- `tests/integration/p0-early-warning-integration.test.ts`: 4/4 PASS
  - Generación de alerta multi-factor con notas y asistencias reales de PostgreSQL.
  - Invariante de degradación conservadora (sin alerta para alumno con señal aislada).
  - Aislamiento multi-inquilino estricto (Tenant B no accede ni evalúa a Tenant A).
  - Persistencia del estado humano de resolución tras recarga.

### Pruebas Playwright Browser E2E (`tests/e2e/p0-02-early-warning.spec.ts`)
- **Caso A (Alerta Multi-Factor)**: Renderiza tarjeta con factores observables detectados y nivel no estigmatizante (PASS).
- **Caso B (Single-Factor)**: Degradación conservadora comprobada en UI; alumno con nota aislada no figura en alertas (PASS).
- **Caso C (Acción Docente)**: Creación de tarea pendiente y resolución de alerta con persistencia validada tras `page.reload()` (PASS).
- **Caso D (Comunicación Familiar)**: Transición desde alerta a Message Wizard, generación de borrador y apertura de modal WhatsApp deep-link con wa.me (PASS, 0 llamadas externas).
- **Caso E (Tenant Isolation)**: Verificación de que Tenant B nunca observa alertas ni alumnos del Tenant A (PASS).
- **Caso F (Mobile Viewport)**: Pantalla móvil de 390x844 sin overflow horizontal ni elementos truncados (PASS).

---

## 6. Verificación de Regresión del Sistema

| Verificación | Comando | Resultado |
| :--- | :--- | :--- |
| **Typecheck** | `npm run test:types` | **PASS** (0 errores) |
| **Lint Ratchet** | `npm run lint:ratchet` | **PASS** (336 advertencias vs baseline 825, 0 errores) |
| **Real-DB Regression** | `npm run test:real-db` | **PASS** (26 suites, 257 tests aprobados) |
| **Production Build** | `npm run build` | **PASS** (Next.js compilado exitosamente) |
| **Playwright P0-02** | `npx playwright test tests/e2e/p0-02-early-warning.spec.ts` | **6/6 PASS** |

---

## 7. Requisitos Promovidos en la Matriz de Realidad

- **`REQ-058`**: `BACKEND_RUNTIME_READY` → **`E2E_USER_READY`** (Early Warning Scoring Compuesto Multi-Factor conectado a `/app/alertas`).
- **`REQ-033`**: `BACKEND_RUNTIME_READY` → **`E2E_USER_READY`** (Flujo Rezago Escolar Multi-Factor con explicabilidad y acciones).
- **`REQ-041`**: `E2E_SAFE_OFF_READY` → **`E2E_USER_READY`** (Hero Flow 3: Escudo de Acompañamiento y Alerta conectado a mensajería familiar).
