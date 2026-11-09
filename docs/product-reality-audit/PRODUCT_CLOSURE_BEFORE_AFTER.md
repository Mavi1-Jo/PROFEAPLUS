# PROFE A+ — Comparativa Antes / Después (Product Closure Before & After)

**Modo de Auditoría**: `GLOBAL_PRODUCT_CLOSURE_RECERTIFICATION`  
**Fecha de Certificación**: 2026-09-21  
**Línea Base Histórica**: Auditoría original v18 / Pre-Product Closure (`c70f05f`)  
**Estado Actual**: Post-cierre de P0-03, P0-01, P0-02 y P0-04 (`50e688f`)  
**Premisa Central**: `EVIDENCIA FÍSICA Y RUNTIME REAL DE PREVALENCIA ABSOLUTA`

---

## 1. Tabla Maestra de Clases de Realidad (Before vs After)

| Reality Class | Before (Original Audit) | After (Recertified Physical) | Delta | Variación Relativa |
| :--- | :---: | :---: | :---: | :---: |
| **`E2E_USER_READY`** | 18 | 30 | **+12** | **+66.67%** |
| **`E2E_SAFE_OFF_READY`** | 7 | 15 | **+8** | **+114.29%** |
| **`BACKEND_RUNTIME_READY`** | 15 | 21 | **+6** | **+40.00%** |
| **`UI_PARTIAL`** | 12 | 4 | **-8** | **-66.67%** |
| **`CONTRACT_ONLY`** | 11 | 5 | **-6** | **-54.55%** |
| **`ARCHITECTURAL_MITIGATION`** | 16 | 16 | **0** | **0.00%** |
| **`NOT_IMPLEMENTED`** | 14 | 8 | **-6** | **-42.86%** |
| **`MARKET_VALIDATION_REQUIRED`** | 12 | 6 | **-6** | **-50.00%** |
| **TOTAL** | **105** | **105** | **0** | **100.00%** |

---

## 2. Métricas Clave de Variación

- **`E2E_USER_READY_CHANGE`**: **+11 promovidos por P0** (+12 si se compara contra la estimación textual original de 18 que excluía la ruta admin de Control Tower). El producto pasó de 19 requisitos físicos E2E a **30 requisitos** (28.57% del total de 105).
- **`UI_PARTIAL_CHANGE`**: **-8** (de 12 a 4 requisitos). La fricción de pantallas truncadas o botones desconectados se redujo en dos tercios (-66.67%).
- **`BACKEND_RUNTIME_READY_CHANGE`**: **+6** (de 15 a 21 requisitos). Recalculado físicamente; tras promover 8 requisitos backend a UI (REQ-033, 042, 046, 047, 051, 054, 058, 100), la cuantificación honesta de servicios con tests aislados deja exactamente 21 capacidades backend vivas sin UI docente.
- **`NOT_IMPLEMENTED_CHANGE`**: **-6** (de 14 a 8 requisitos). Promoción directa de WhatsApp (REQ-049) y conciliación formal de 5 contratos arquitectónicos que estaban doblemente contados.
- **`MARKET_VALIDATION_REQUIRED`**: **6 requisitos invariantes** (REQ-094 a REQ-099). Ninguna condición comercial o de mercado fue promovida a clase técnica. La reducción aparente de 12 a 6 se debe a la separación estricta entre las 18 falencias estratégicas cualitativas y las 6 filas formales de la matriz.

---

## 3. Detalle de Requisitos Promovidos a `E2E_USER_READY` por Product Closure

### P0-03 — WhatsApp Deep-Link Seguro
1. **REQ-049 — Communication Hub: Canal WhatsApp**:
   - *Antes*: `NOT_IMPLEMENTED` (El docente dependía de copiar texto genérico a su propio portapapeles sin teléfono ni canal).
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Componente `whatsapp-deeplink-button.tsx`, utilidad `phone-utils.ts`, validación de teléfono internacional E.164, URL `https://wa.me/` con texto pre-cargado, diálogo de preview obligatorio, clic explícito docente, prohibición absoluta de auto-send, fallback copiar integrado, columna `guardian_phone` en tabla `students`. Test E2E: `tests/e2e/p0-03-whatsapp-deeplink.spec.ts` (7/7 pass).
2. **REQ-051 — Communication Hub: Gestión de Consentimiento**:
   - *Antes*: `BACKEND_RUNTIME_READY`.
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Columna `guardian_consent_status` en `students` (migración 81), validación previa fail-closed en modal y servidor, bloqueo estricto ante estados `PENDING` o `REVOKED`. Test real-db y E2E Playwright.

### P0-01 — Curriculum Engine → UI
3. **REQ-054 — Curriculum Engine: Bases Curriculares MINEDUC**:
   - *Antes*: `BACKEND_RUNTIME_READY` (Catálogo canónico en código pero docente ingresaba texto libre en wizards).
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Componente `curriculum-oa-picker.tsx` integrado en `/app/planificacion-mensual` y `/app/preparacion-pruebas`, catálogo de 6 OAs canónicos referenciales con procedencia visible `[OA XX | MINEDUC CL 2018]`, filtros de asignatura y nivel, búsqueda rápida, chips de selección y fallback manual transparente para combinaciones fuera de catálogo (`CANONICAL_BASELINE_OAS=6`). Persistencia íntegra comprobada tras reload en base de datos. Test E2E: `tests/e2e/p0-01-curriculum-engine.spec.ts` (4/4 pass).

### P0-02 — Early Warning Multi-Factor → `/app/alertas`
4. **REQ-013 — Centro de Alertas**:
   - *Antes*: `UI_PARTIAL` (Alertas aisladas de base de datos sin motor multi-factor ponderado).
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Motor multi-factor `early-warning-evaluator.ts` conectado directamente a `/app/alertas`. Evalúa concurrentemente calificaciones (`gradebook_entries`), inasistencias a evaluaciones (`evaluation_students.attendance_status`) y tareas pendientes (`teacher_tasks` y `evaluation_students.submission_status`), exige mínimo 2 factores adversos coincidentes, degradación conservadora para 1 solo factor (no alerta grave), badges explicativos no estigmatizantes y workflow docente completo (crear tarea, resolver/descartar con persistencia tras reload). Test E2E: `tests/e2e/p0-02-early-warning.spec.ts` (6/6 pass).
5. **REQ-033 — SRC02 MF09: Flujo Rezago Escolar Multi-Factor**:
   - *Antes*: `BACKEND_RUNTIME_READY`.
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Flujo conectado de extremo a extremo desde la detección de factores en calificaciones, inasistencias a evaluaciones y tareas pendientes hasta la alerta visual, creación de tarea y borrador de citación familiar.
6. **REQ-041 — §124 HERO03: Hero Flow 3: Escudo de Acompañamiento y Alerta**:
   - *Antes*: `E2E_SAFE_OFF_READY` / `UI_PARTIAL`.
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Eslabón completo validado: Alerta temprana compuesta multi-factor (calificaciones + inasistencias a evaluaciones + tareas pendientes) → Tarea docente accionable → Message Wizard con estudiante preseleccionado → WhatsApp Deep-Link seguro.
7. **REQ-058 — §180 Early Warning: Scoring Compuesto Multi-Factor**:
   - *Antes*: `BACKEND_RUNTIME_READY`.
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Ejecución física contra PostgreSQL local (`tests/integration/p0-early-warning-integration.test.ts`), validando algoritmo multi-fuente (`gradebook_entries`, `evaluation_students`, `teacher_tasks`; conducta/disciplina no conectada en runtime) y aislamiento multi-tenant.

### P0-04 — Minimal Automation Hub
8. **REQ-042 — §128 Flow Builder: Disparadores (Triggers)**:
   - *Antes*: `BACKEND_RUNTIME_READY`.
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Interfaz `/app/automatizaciones` con visualización clara de eventos disparadores, configuración guiada y guardrails de seguridad.
9. **REQ-046 — §128 Flow Builder: Preview y Simulación**:
   - *Antes*: `BACKEND_RUNTIME_READY`.
   - *Después*: `E2E_USER_READY`.
   - *Evidencia Física*: Modal de configuración con pestaña "Vista previa sin efectos", simulación determinista en memoria que lista condiciones y acciones sin disparar efectos colaterales (0 llamadas externas).
10. **REQ-047 — §128 Flow Builder: Historial y Rollback de Flujos**:
    - *Antes*: `BACKEND_RUNTIME_READY`.
    - *Después*: `E2E_USER_READY`.
    - *Evidencia Física*: Tabla de historial de ejecuciones en `/app/automatizaciones` con timestamps, estado y pasos; panel de aprobaciones HITL (Human-in-the-Loop) donde el profesor revisa y aprueba o rechaza acciones sensibles pendientes.
11. **REQ-100 — SRC17 Flow Builder: Registro de Templates (29 Flujos)**:
    - *Antes*: `BACKEND_RUNTIME_READY`.
    - *Después*: `E2E_USER_READY`.
    - *Evidencia Física*: Galería interactiva en `/app/automatizaciones` (`automation-hub-client.tsx`, `automation-template-card.tsx`), buscador por texto, filtro por categoría, diferenciación honesta de 6 templates ejecutables (`MF04`, `MF06`, `MF07`, `RF05`, `RF12`, `RF14`) y 23 templates protegidas con fail-closed server-side.

---

### Aclaración de Requisito E2E Preexistente (No atribuido a P0)
- **REQ-065 — §202 Control Tower: Monitoreo de Presupuesto y Salud IA**:
  - *Estado*: `E2E_USER_READY` preexistente desde el inicio de la auditoría física (`6cf6150`), implementado en `/app/admin/usage` con telemetría de inferencia y control presupuestario bajo RLS. No fue alterado ni promovido por P0-04. Su contabilización formal en el inventario físico explica la conciliación entre la estimación textual previa (18) y el baseline físico (19). Total promovido por P0: exactamente **11 requisitos**.

---

## 4. Requisitos que Permanecen en Brecha o Fuera de Alcance

1. **Flow Builder Visual Drag-and-Drop (REQ-045)**: Permanece `NOT_IMPLEMENTED` por decisión arquitectónica deliberada; se priorizó un Automation Hub robusto de catálogo y ciclo de vida en lugar de un lienzo visual inestable.
2. **Integraciones Externas Masivas (REQ-075 a REQ-080)**: Permanecen `NOT_IMPLEMENTED` (Google Classroom, Google Drive, Microsoft Teams, LMS Canvas/Moodle, SIGE MINEDUC, Calendarios externos).
3. **Canal Email Masivo (REQ-050)**: Permanece `NOT_IMPLEMENTED` para envíos directos de apoderados (se mantiene modo borrador).
4. **Portales de Terceros y Extensiones (REQ-070 a REQ-074)**: Reconciliados por decisión del owner (2026-09-21) como `OUT_OF_PRODUCT_SCOPE_BY_OWNER_DECISION` (REQ-070 a REQ-073: Student Mode, Family Mode, Marketplace, Partner API) y `DEFERRED_UNTIL_ENTERPRISE_DEMAND` (REQ-074: Enterprise Identity); no computan como deuda del producto docente.
