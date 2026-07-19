# ADR: Modelo de Persistencia COMPLETION-01

## 4.1 Problema
Las funcionalidades clave (Rúbricas, Historial de Correcciones e Informes Pedagógicos) carecen de persistencia real porque las tablas originales (`rubrics`, `assessments`, `documents`) fueron eliminadas en una migración anterior (`20260509000000_drop_empty_legacy_tables.sql`) al detectarse sin datos en producción. Actualmente las Server Actions devuelven arreglos vacíos o errores hardcodeados de contención. Adicionalmente, el modelo actual de la memoria pedagógica (`student_memories`) y del historial de correcciones no diferencia entre borrador de IA y resultado aprobado por el docente, lo cual vulnera los principios del producto (la IA genera borradores, el docente aprueba).

## 4.2 Alternativas evaluadas

### Alternativa A: Recrear tablas legacy
Consiste en volver a crear las tablas `rubrics`, `assessments` y `documents` con su estructura original.
- **Pros:** Minimiza cambios en el frontend y en las acciones actuales, al reutilizar los nombres e interfaces legacy.
- **Contras:** Revive deuda técnica; duplica datos (por ejemplo, `assessments` duplicaría la función de `assessment_submissions` y `gradebook_entries`); `documents` es un nombre ambiguo, al igual que `assessments`; no resuelve el flujo borrador vs. aprobación nativamente.

### Alternativa B: Integrar todo en tablas modernas existentes
Consiste en extender las tablas actuales, usando campos JSON y estados para soportar los borradores.
- **Pros:** Consolida las entidades, aprovechando RLS e índices ya existentes. Para correcciones, usar `assessment_submissions` y `gradebook_entries` es lo natural.
- **Contras:** Las rúbricas y los informes son entidades de dominio independientes y forzarlas dentro de `courses` o `evaluations` viola la normalización de la base de datos. 

### Alternativa C: Creación de entidades canónicas mixtas y flujos de estado (Seleccionada)
Consiste en una combinación estratégica:
1. **Rúbricas:** Crear una nueva entidad canónica `teacher_rubrics` con soporte de estados y Criterios JSONB.
2. **Correcciones (Grading):** Reutilizar `assessment_submissions` (borrador) y `gradebook_entries` (aprobado), eliminando el concepto legacy de `assessments`.
3. **Informes Pedagógicos:** Crear una nueva tabla `pedagogical_reports` (reemplazo de `documents`), con campos explícitos para borradores, estado y revisión docente.
4. **Memoria Pedagógica:** Alterar la tabla existente `student_memories` para añadir soporte a estados (`status`, `draft_content_json`, `approved_at`, `superseded_at`), evitando borrarla pero adaptándola al nuevo flujo obligatorio.
5. **Historial del Estudiante:** Reutilizar consultas a las entidades existentes (`messages`, `pedagogical_reports`, `gradebook_entries`, `evaluations`) mediante un wrapper robusto, evitando crear una tabla separada que duplique el historial de eventos.

## 4.3 Decisión
**Se adopta la Alternativa C.**
- **Justificación:** Evita la duplicación de datos al integrar las notas directamente en el `gradebook_entries` y `assessment_submissions`. Asegura que las rúbricas y reportes tengan su propio ciclo de vida (borrador -> aprobado -> archivado) en tablas especializadas (`teacher_rubrics`, `pedagogical_reports`). Mantiene el modelo de datos limpio y alinea los nombres con su verdadero propósito de dominio.
- **Tablas legacy NO recreadas:** `rubrics`, `assessments`, `documents`.
- **Tablas modernas reutilizadas/alteradas:** `student_memories` (se altera para soportar ciclo de vida), `assessment_submissions` (para historial de correcciones borrador), `gradebook_entries` (para historial de correcciones aprobadas).
- **Tablas nuevas creadas:** `teacher_rubrics`, `pedagogical_reports`.
