# Reporte Fase K: Documentos Institucionales Avanzados

## 1. Qué se implementó
Se implementó el módulo de Documentos Institucionales Avanzados, permitiendo a los docentes crear informes, actas y otros documentos formales, tanto manualmente como a través de la asistencia de la IA (Gemini). Se implementaron funciones completas de CRUD, control de estados (borrador, revisado, aprobado, archivado) y niveles de riesgo.

## 2. Decisión de arquitectura
Se decidió crear una tabla nueva y dedicada, `institutional_documents`, en lugar de acoplar estos documentos avanzados a la tabla genérica y antigua `documents`. Esto permitió mantener la compatibilidad con el sistema anterior sin romper ninguna funcionalidad, agregando relaciones nativas a componentes del sistema como `courses`, `students`, `evaluations`, etc., de manera flexible a través de los ID y campos GIN (`source_context`, `metadata`).

## 3. Migración
Se creó la migración `20260506000000_institutional_documents.sql` que incluye:
- Tabla `institutional_documents` con RLS activado (`owner-only`).
- Restricciones (`CHECK`) en los campos de estado (`status`), tipo de documento (`document_type`) y nivel de riesgo (`risk_level`).
- Índices correspondientes en las FKs y campos GIN (`source_context` y `metadata`).
- Trigger idempotente `set_updated_at`.

## 4. Server actions
Se implementaron en `src/app/actions/institutional-documents.ts`:
- `getInstitutionalDocuments`
- `getInstitutionalDocumentContext`
- `generateInstitutionalDocument`
- `createManualInstitutionalDocument`
- `updateInstitutionalDocumentStatus`
- `updateInstitutionalDocumentContent`
- `deleteInstitutionalDocument`
- `runQualityCheckForInstitutionalDocument`

Las funciones usan siempre `createClient()` de Supabase en SSR.

## 5. Datos reales conectados
Mediante `Promise.allSettled`, la función `getInstitutionalDocumentContext` inyecta todo el contexto real del docente a la IA:
- `courses`
- `students`
- `evaluations`
- `gradebook_entries`
- `alerts`
- `teacher_tasks`
- `weekly_summaries`
- `reinforcement_suggestions`
- `teaching_resources`
- `question_bank_items`
- Contadores de rendimiento bajo (`grade < 4.0`).

## 6. UI
Se crearon componentes bajo `src/components/institutional-documents`:
- `generate-institutional-document-button.tsx` (Modal IA).
- `institutional-document-form.tsx` (Modal de creación manual sin IA).
- `institutional-document-context-card.tsx` (Card de resúmenes de conteo del contexto institucional).
- `institutional-document-list.tsx` (Lista de documentos interactiva).
Además, la página `src/app/app/documentos-institucionales/page.tsx` protege y agrupa la vista (con manejo público de estado vacío).

## 7. Quality checker
Integración segura y exitosa. El `runQualityCheckForInstitutionalDocument` consume el API de revisiones pasando `sourceType: "custom"` con el contenido del borrador, guardando posteriormente las referencias en la propiedad `metadata` del chequeo para no corromper la consistencia estructural nativa del motor de Postgres. 

## 8. Uso IA
La generación es totalmente a la carta. Utiliza los topes y métricas de consumo preexistentes, validando `assertWithinPlanLimit`. Se emplea un prompt pedagógico formal, asegurando el formato estricto JSON y un tono chileno formal.

## 9. Seguridad
- Reglas de autenticación SSR.
- RLS protege accesos (sólo propietario / `auth.uid() = user_id`).
- Ningún texto es enviado directamente a cliente; toda creación está protegida por `requireAuth`.
- `process.env.GEMINI_API_KEY` protegido, jamás expuesto al front-end.
- Ningún entorno local `.env.local` registrado.

## 10. Validaciones técnicas
Los comandos fueron ejecutados:
- `npm run lint`: OK
- `npm run build`: OK
- `npm test`: OK

Todos validan que los archivos no contengan problemas de tipado o construcciones erradas, confirmando Exit code `0` de Next.js Turbopack y ESLint.

## 11. Próximo paso
Siguiente: Fase L / QA global A→K y preparación de piloto/deploy.
