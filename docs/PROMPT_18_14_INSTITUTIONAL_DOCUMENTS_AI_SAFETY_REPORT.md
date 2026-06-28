# PROMPT 18.14 — AI Safety en Documentos institucionales

## 1. Objetivo
Integrar AI Safety en Documentos institucionales, sin romper el flujo actual. La IA debe seguir ayudando a crear documentos institucionales, pero Gemini no debe recibir información PII, diagnósticos, ni datos sensibles como nombres de estudiantes individuales, correos o teléfonos, y la salida debe permanecer como un borrador seguro.

## 2. Alcance
- Integración exclusiva en Documentos institucionales.
- Server actions de generación de documentos institucionales.
- Formulario de UI para documentos institucionales.
- Módulos no tocados: Evaluaciones, Dashboard global, Billing, Admin, MercadoPago, etc.

## 3. Archivos creados
- `src/lib/ai-safety/institutional-document-safe-context.ts`
- `src/lib/ai-safety/institutional-document-safe-context.test.ts`
- `docs/PROMPT_18_14_INSTITUTIONAL_DOCUMENTS_AI_SAFETY_REPORT.md`

## 4. Archivos modificados
- `src/app/actions/institutional-documents.ts`
- `src/components/institutional-documents/generate-institutional-document-button.tsx`
- `src/lib/ai-safety/data-safety-check.ts`
- `docs/CURRENT_PROJECT_STATUS.md`

## 5. Flujo anterior
El docente escribía el tipo de documento, objetivo, audiencia, y contexto adicional libre. Gemini recibía todos estos textos crudos sin un chequeo local, junto con el contexto crudo del curso, pudiendo incluir PII en las variables del formulario si el docente copiaba contenido inadecuado (ej: diagnósticos o denuncias).

## 6. Flujo nuevo seguro
1. El docente introduce datos en el formulario.
2. Cada campo de texto libre (objetivo, audiencia, contexto) pasa por `prepareInstitutionalDocumentFreeTextForAi`.
3. Si el chequeo retorna `red` (ej: salud, familiar sensible, disciplina), la generación se bloquea antes de llamar a Gemini y antes de gastar cuota, devolviendo un error amigable.
4. Si pasa, los datos se minimizan u omiten si es necesario.
5. Se envía un prompt seguro reforzado con instrucciones estrictas de privacidad institucionales.

## 7. Datos que el usuario sigue viendo
- Formulario de creación manual o con IA completo.
- SafeModeNotice explicativo sobre los datos sensibles.

## 8. Datos que recibe la IA
- Tipo de documento (ej: acta, comunicado).
- Objetivo y Audiencia sanitizados.
- Contexto adicional (texto libre sanitizado).
- Resumen puramente estadístico (numérico) del contexto.

## 9. Datos excluidos de la IA
- Nombres reales, studentId, teacherDisplayName, nombres/apellidos de apoderados, correos/teléfonos, RUT, salud, familia sensible.

## 10. Data Safety Check
Se implementó `prepareInstitutionalDocumentFreeTextForAi` devolviendo un `teacherMessage` específico para Documentos institucionales en caso de rechazo, amparándose en el mismo check genérico robusto.

## 11. Manejo de documentos largos
No se aplican truncamientos nuevos ya que el módulo contaba con `assertTextWithinLimit` de 10_000 chars, y el sanitizer respeta 2000 chars para los campos libres de IA.

## 12. Minimización de datos estructurados
El contexto estructurado para documentos institucionales usa `context.summary` que solo contiene métricas cuantitativas globales (coursesCount, studentsCount, lowGradesCount, etc.) por lo cual ya era naturalmente anónimo.

## 13. UI Modo Seguro
Se agregó `<SafeModeNotice className="mt-2" />` debajo del `Textarea` del contexto en el formulario de generación AI, logrando el aviso preventivo discreto requerido.

## 14. Qué NO se integró todavía
Evaluaciones, Billing, Admin, y cualquier otro módulo no explícitamente mencionado.

## 15. Validaciones
- `student-alias.test.ts`: Passed (✅)
- `ai-safe-payload.test.ts`: Passed (✅)
- `data-safety-check.test.ts`: Passed (✅)
- `message-safe-context.test.ts`: Passed (✅)
- `report-safe-context.test.ts`: Passed (✅)
- `weekly-summary-safe-context.test.ts`: Passed (✅)
- `monthly-planning-safe-context.test.ts`: Passed (✅)
- `institutional-document-safe-context.test.ts`: Passed (✅)
- `npm run lint`: Passed (✅)
- `npx tsc --noEmit`: Passed (✅)
- `npm run build`: Passed (✅)

## 16. Seguridad
- Supabase remoto: No tocado
- Migraciones: No ejecutadas
- MercadoPago: No tocado
- Production: No tocada
- Push: No realizado
- Secrets impresos: Ninguno

## 17. Riesgos pendientes
Ninguno funcional grave identificado. El sistema es "fail-closed" respecto a información PII y diagnóstica. 

## 18. Próximo paso recomendado
Integrar AI Safety en Evaluaciones.
