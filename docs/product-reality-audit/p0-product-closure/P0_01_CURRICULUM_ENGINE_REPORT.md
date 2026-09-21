# PROFE A+ — Reporte de Cierre y Certificación P0-01 (Curriculum Engine → UI)

**Fecha**: 2026-09-21  
**Estado**: `CERTIFIED_E2E_USER_READY`  
**Objetivo**: Reducir la entrada manual de Objetivos de Aprendizaje y conectar físicamente el Curriculum Engine existente con los flujos docentes reales, bajo el principio de Veracidad Curricular.

---

## 1. Preimplementation Reality Check

| Indicador | Valor Auditado | Notas de Verificación |
| :--- | :--- | :--- |
| `P0_01_PRECHECK` | **PASS** | Inspección física previa de dataset, consumidores y runtime |
| `OA_DATASET_TOTAL` | **6** | `CANONICAL_BASELINE_OAS` en `curriculum-engine-service.ts` |
| `COUNTRIES_COVERED` | `['CL']` | Chile (Muestra de referencia canónica MINEDUC) |
| `GRADES_COVERED` | `['BASICA_1_4', 'BASICA_5_6', 'MEDIA_1_2']` | Cobertura muestral acotada |
| `SUBJECTS_COVERED` | `['LENGUAJE', 'MATEMATICAS', 'CIENCIAS_NATURALES', 'HISTORIA_GEOGRAFIA_CS']` | 4 asignaturas con OAs de referencia |
| `PROVENANCE_STATUS` | `CANONICAL_MINEDUC_2018_REFERENCE_SAMPLE` | Provenance verificable y estructurada |
| `P0_01_MIGRATION_REQUIRED` | **false** | Esquema existente (`monthly_plans.general_objective` y `test_prep_documents.objective_text` tipo `TEXT`) almacena de forma íntegra texto con procedencia formateada |

---

## 2. Principio de Veracidad Curricular

1. **Sin declaraciones falsas de cobertura**: La interfaz no declara ni insinúa poseer "todo el currículum oficial", "cobertura completa MINEDUC" ni sustitutos de fuentes oficiales.
2. **Distinción visual y funcional**:
   - `OA sugeridos disponibles en PROFE A+` (búsqueda rápida, filtros y selección por chips).
   - `Ingreso manual de OA` (área de texto libre con conteo de caracteres y aviso informativo).
3. **Manejo honesto de combinaciones sin catálogo**:
   - Cuando no existen sugerencias para la combinación país/nivel/asignatura seleccionada, se despliega:
     *"Todavía no tenemos objetivos sugeridos para esta combinación. Puedes escribirlos manualmente."*
   - Un botón en 1 clic cambia a modo manual, garantizando que el docente nunca se quede bloqueado.

---

## 3. Arquitectura y Componentes Implementados

### A. Helpers y Utilidades Curriculares (`src/lib/curriculum/curriculum-engine-service.ts`)
- `normalizeSubject(raw?: string): SubjectArea | undefined`: Normaliza nombres de asignaturas libres (ej: "Lenguaje y Comunicación" → `LENGUAJE`, "Historia y Geografía" → `HISTORIA_GEOGRAFIA_CS`).
- `normalizeEducationLevel(raw?: string): EducationLevel | undefined`: Mapea grados a ciclos curriculares oficiales (`1°-4° Básico` → `BASICA_1_4`, etc.).
- `formatObjectiveWithProvenance(oa: LearningObjective): string`: Genera representación estándar con procedencia:
  `[OA 01 | MINEDUC CL 2018] Reconocer que los textos escritos...`
- `formatMultipleObjectives(oas: readonly LearningObjective[]): string`: Combina múltiples objetivos seleccionados con saltos de línea y procedencia intacta.
- `parseObjectiveProvenance(text: string)`: Extrae código, país, versión y determina si proviene de catálogo.
- `searchLearningObjectives(query, filters, customCatalogue)`: Búsqueda reactiva por texto o código sobre el dataset canónico.

### B. Componente Reutilizable (`src/components/curriculum/curriculum-oa-picker.tsx`)
- Selector de modo (Sugeridos vs. Manual).
- Filtros reactivos por asignatura y ciclo/nivel preseleccionados según el formulario contenedor.
- Barra de búsqueda por texto o código (`OA 01`, `fracciones`, etc.).
- Tarjetas de selección con checkbox y chips de OAs elegidos.
- Textarea final editable que permite al docente afinar la redacción antes de guardar.
- Modo manual directo y fallback automático con mensaje verídico.
- Totalmente responsive y optimizado para móvil (390px) y desktop.

### C. Integración en Flujos Docentes
1. **Planificación Mensual (`MonthlyPlanWizard`)**:
   - Reemplaza el textarea plano por `CurriculumOaPicker`.
   - Sincroniza automáticamente la asignatura y nivel elegidos en el wizard con los filtros del picker.
   - Preserva la procedencia al guardar y recargar la planificación en la base de datos real.
2. **Preparación de Pruebas (`TestPrepWizard`)**:
   - Integra `CurriculumOaPicker` en el Paso 3 (Contenidos y Objetivos).
   - Refleja el objetivo seleccionado en el resumen del Paso 4 y en el documento creado.

---

## 4. Evidencia de Pruebas

### A. Playwright Browser E2E Real (`tests/e2e/p0-01-curriculum-engine.spec.ts`)
Ejecutado sobre servidor local real y base de datos Supabase:
- **Caso A**: `Monthly Planning` → Seleccionar OA 01 del catálogo → Guardar planificación → Recargar página → Verificar persistencia íntegra de `[OA 01 | MINEDUC CL 2018]` (**PASS**).
- **Caso B**: Combinación sin catálogo ("Educación Física") → Verificar estado honesto ("Todavía no tenemos objetivos sugeridos...") → Fallback manual libre → Guardar y verificar persistencia (**PASS**).
- **Caso C**: `Test Prep Wizard` → Seleccionar OA 05 de Lectura en Paso 3 → Verificar en resumen Paso 4 → Crear documento y validar visualización (**PASS**).
- **Caso D**: Mobile Viewport (390x844) → Seleccionar filtros de Matemática y ciclo 1°-4° básico → Seleccionar OA 04 sin desbordes ni problemas de accesibilidad (**PASS**).
- **Resultado Playwright**: **4 / 4 PASSED (100%)**

### B. Pruebas Unitarias
- `tests/unit/curriculum-engine-helpers.test.ts`: **17 / 17 PASSED** (normalización, procedencia, búsqueda, filtros, multi-OA).
- `tests/unit/curriculum-oa-picker.test.tsx`: **8 / 8 PASSED** (render, tabs, selección, chips, textarea, fallback manual).
- `tests/unit/curriculum-engine.test.ts`: **7 / 7 PASSED** (cobertura curricular y gaps históricos).
- **Total Unit**: **32 / 32 PASSED**

### C. Pruebas de Integración y Tenant Isolation
- `tests/integration/p0-curriculum-integration.test.ts`: **4 / 4 PASSED** (persistencia en DB real con RLS, procedencia preservada en `monthly_plans` y `test_prep_documents`, aislamiento estricto entre tenants).

### D. Calidad de Código y Build
- `npm run test:types`: **0 errores** (TypeScript estricto PASS).
- `npm run lint:ratchet`: **0 errores, 336 warnings** (Baseline 825, PASS).
- `npm run build`: **Compilación exitosa** (Next.js 16 Turbopack PASS).

---

## 5. Clasificación de Realidad del Producto

- **Requisito Promovido**:
  - `REQ-054` (Curriculum Engine — Bases Curriculares MINEDUC): `BACKEND_RUNTIME_READY` → **`E2E_USER_READY`**.
- **Requisitos Preservados (sin UI de dashboard todavía)**:
  - `REQ-055` (Curriculum Engine — Cálculo de Cobertura Curricular): Permanece `BACKEND_RUNTIME_READY`.
  - `REQ-056` (Curriculum Engine — Detección de Gaps Curriculares): Permanece `BACKEND_RUNTIME_READY`.
  - `REQ-057` (Curriculum Engine — Alineación de Evaluaciones con OAs): Permanece `UI_PARTIAL`.
