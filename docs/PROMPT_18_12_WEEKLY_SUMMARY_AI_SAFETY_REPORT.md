# PROMPT 18.12 — AI Safety en Weekly Summary

## 1. Objetivo
Integrar la arquitectura de AI Safety en el módulo de Weekly Summary (Resumen Semanal), garantizando que la información sensible de los estudiantes (nombres, diagnósticos, datos familiares) no sea enviada a los modelos de inteligencia artificial, mientras se preserva la capacidad del sistema de generar resúmenes pedagógicos agregados útiles.

## 2. Alcance
- **Módulo integrado:** Weekly Summary / Resumen semanal.
- **No se tocó:** Planificación mensual, Documentos institucionales, Evaluaciones, Dashboard global, Billing, Admin, MercadoPago, Production.
- **Cambios funcionales al usuario:** Mínimos. Se agregó el componente educativo `SafeModeNotice` cerca del botón de generar resumen.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-safety/weekly-summary-safe-context.ts` | Builder específico para crear un contexto seguro para el prompt del resumen semanal. |
| `src/lib/ai-safety/weekly-summary-safe-context.test.ts` | Suite de tests para validar que el builder filtra información sensible y conserva la pedagógica. |
| `docs/PROMPT_18_12_WEEKLY_SUMMARY_AI_SAFETY_REPORT.md` | Este documento de auditoría. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/lib/ai-safety/data-safety-check.ts` | Se agregó `prepareWeeklySummaryFreeTextForAi` para reutilizar el Data Safety Check. |
| `src/app/actions/weekly-summary.ts` | Se integró `buildWeeklySummaryAiSafeContext` para construir el prompt seguro y bloquear datos crudos. |
| `src/components/weekly-summary/generate-weekly-summary-button.tsx` | Se incorporó el componente `SafeModeNotice` en la UI. |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualización de estado del proyecto. |

## 5. Flujo anterior
El docente oprimía "Generar resumen". El backend recopilaba los títulos de las principales alertas y tareas, junto con datos agregados, y los enviaba crudos al prompt de Gemini, arriesgando la exposición de nombres reales y diagnósticos mencionados en dichos títulos.

## 6. Flujo nuevo seguro
El docente oprime "Generar resumen". El backend recopila los títulos de alertas y tareas. Antes de construir el prompt, cada título y campo de texto libre pasa por `prepareWeeklySummaryFreeTextForAi` (Data Safety Check local). Si el texto contiene niveles *Rojo* (nombres crudos detectados, diagnósticos, RUT, etc.), se descarta o minimiza localmente. Gemini solo recibe datos sanitizados y agregados junto a directivas estrictas.

## 7. Datos que el docente sigue viendo
El docente ve el resumen generado (borrador). Sigue teniendo acceso completo a las alertas y tareas originales desde la interfaz de la plataforma, que no ha sido alterada.

## 8. Datos que recibe la IA
- Contexto agregado del curso (cantidad de tareas, alertas, evaluaciones).
- Período semanal.
- Títulos de tareas y alertas *sanitizados* (sin nombres ni diagnósticos).
- Logros y riesgos *sanitizados*.
- Instrucciones de seguridad de AI Safety (`teacherReviewRequired`, no diagnósticos, no juicios, enfoque agregado).

## 9. Datos excluidos de la IA
- Nombres reales de estudiantes.
- `studentId` u otros identificadores directos.
- Diagnósticos, información de salud, o datos familiares.
- Decisiones académicas/disciplinarias finales y rankings de riesgo.

## 10. Data Safety Check
Se aplica a nivel local antes de llegar al credit guard o a la IA. Reutiliza las expresiones regulares y diccionarios preexistentes, minimizando en caso de *Amarillo* y descartando por completo el elemento en caso de *Rojo*.

## 11. Minimización de datos estructurados
En Weekly Summary, los datos estructurados son en su mayoría agregados (conteos). Los datos no estructurados sensibles venían en los títulos (`topAlerts` y `topTasks`).

## 12. Manejo multi-estudiante
Como `weekly-summary.ts` ya trabaja con conteos y solo expone títulos, el riesgo de filtración se mitigó descartando los nombres propios detectados en esos títulos sin necesidad de hacer round-trips a la BD para generar alias.

## 13. UI Modo Seguro
- `SafeModeNotice` se agregó de forma discreta arriba del selector de créditos en `generate-weekly-summary-button.tsx`.

## 14. Qué NO se integró todavía
- Planificación mensual.
- Documentos institucionales.
- Evaluaciones.

## 15. Validaciones
Todas las suites pasaron correctamente: `student-alias.test.ts`, `ai-safe-payload.test.ts`, `data-safety-check.test.ts`, `message-safe-context.test.ts`, `report-safe-context.test.ts`, `weekly-summary-safe-context.test.ts`. El build y el linting fueron exitosos.

## 16. Seguridad
- No se tocaron `MercadoPago`, `Supabase remoto`, ni `Production`.
- No hay impresión de secrets.
- No se crearon migraciones.

## 17. Riesgos pendientes
El `Data Safety Check` local podría ser muy estricto y descartar alertas que solo mencionan el primer nombre del alumno si coinciden con los triggers, lo cual es preferible ("fail-closed") pero podría reducir un poco el contexto para Gemini.

## 18. Próximo paso recomendado
Continuar con la integración de AI Safety en el módulo de Evaluaciones o Planificación Mensual, aplicando el mismo patrón.
