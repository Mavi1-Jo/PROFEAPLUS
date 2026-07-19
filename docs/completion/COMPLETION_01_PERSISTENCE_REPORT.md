# COMPLETION 01: Reporte de Persistencia

## Resumen Ejecutivo
Se implementó un modelo de persistencia definitivo que reemplaza a los "stubs" legacy para rúbricas, reportes pedagógicos, correcciones de AI, y memorias pedagógicas. El modelo impone un ciclo de vida estricto Borrador -> Revisión -> Aprobación, asegurando que ninguna salida de la IA sea tratada como verdad canónica sin el consentimiento docente, y que el entorno de datos esté protegido mediante políticas de `RLS` que impiden vulnerabilidades IDOR.

## Migración (`20260719120000_completion_01_persistence_model.sql`)
Se introdujo una nueva migración que:
- Crea `teacher_rubrics` con soporte de borrador/archivo.
- Crea `pedagogical_reports` con un flujo transaccional.
- Crea `grading_records` para documentar la auditoría completa de una calificación (prompting, sugerencia, edición).
- Modifica `student_memories` eliminando el constraint único de estudiante para permitir historial versionado (superseded).
- Habilita `RLS` restrictivo que cruza las relaciones (el `course_id`, `student_id`, y `evaluation_id` deben pertenecer al `auth.uid()`).

## Refactorización de Actions y Server State
- **Rúbricas (`rubrics.ts`)**: Implementa CRUD local (`getRubric`, `createRubric`, `updateRubric`, `deleteRubricDraft`, `archiveRubric`, `duplicateRubric`).
- **Informes (`documents.ts`)**: Implementa `listReports`, `getReport`, `saveReportDraft`, `updateReportDraft`, `approveReport`, `archiveReport`, `deleteReportDraft`.
- **Correcciones (`assessments.ts`)**: Define `grading_records` y unifica la sincronización de la aprobación hacia `gradebook_entries`, para garantizar que el gradebook sea idempotente y central. Se proveen acciones CRUD (`listGradingRecords`, `saveGradingDraft`, `updateTeacherReview`, `approveGradingRecord`, `archiveGradingRecord`).
- **Memoria e Historial (`memory.ts`)**: Establece el `getStudentHistory` unificado sin N+1, y provee `saveStudentMemoryDraft` y `approveStudentMemory`, gestionando el superseding de versiones anteriores.

## Limitaciones Detectadas
- **Pruebas de Base Local (`Supabase CLI`)**: Debido a un fallo en el entorno host local de Docker Desktop (`pipe no encontrado`), no fue posible levantar la instancia local de Postgres para hacer replay de la migración `20260719120000` y certificar empíricamente el bloqueo de las políticas RLS cruzadas con un `Usuario B`. Esto está documentado en `KNOWN_BLOCKERS.md`.

## Conclusión
La lógica de negocio y esquemas fueron completamente adaptados y testados en TypeScript local (pasando 52 tests unitarios sin warnings). Sin embargo, al no disponer de Supabase CLI local ejecutable, la certificación no se puede declarar 100% "APROBADA" en esta ronda hasta que se resuelva el problema de Docker, ya que la validación SQL/RLS es obligatoria.
