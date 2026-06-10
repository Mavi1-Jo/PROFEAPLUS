# PROMPT 15.8G-1 — Cierre refactor IA Preparación

## 1. Objetivo
Cerrar el cambio pendiente detectado en la auditoría 16.0A referente a `src/app/actions/test-prep.ts`, decidiendo si se consolida o se descarta la refactorización de la integración con Gemini para la Preparación de Pruebas.

## 2. Diff revisado
El `diff` mostraba la reescritura de las funciones internas:
- `generateGeminiTextForTestPrepBlueprint`
- `generateGeminiTextForTestPrepQuestions`

Se eliminó en ambas funciones el fallback REST de Gemini de forma manual (que llamaba directamente a la API v1beta con HTTP POST) y se modernizó el llamado nativo al SDK `@google/genai` usando `contents: [{ role: "user", parts: [{ text: args.prompt }] }]` junto con la declaración oficial de `config: { responseMimeType: "application/json", responseSchema }`.

## 3. Causa raíz corregida
El código anterior arrastraba una deuda técnica de fallback debido a problemas previos de parseo en el SDK. Al estabilizar el SDK en iteraciones previas del proyecto, el fallback HTTP era innecesario, agregaba verbosidad e impedía la validación estructurada nativa (JSON schemas) que Gemini ahora soporta perfectamente por SDK.

## 4. Comparación con Planificación Mensual
| Área | Planificación Mensual | Test Prep final | Estado |
|---|---|---|---|
| SDK Gemini | `@google/genai` | `@google/genai` | Alineados |
| `contents` | Estructurado | Estructurado | Alineados |
| `responseMimeType` | `"application/json"` | `"application/json"` | Alineados |
| `responseSchema` | Sí (`zodSchema`) | Sí (`blueprintSchema` / `questionsSchema`) | Alineados |
| Manejo de error | try/catch tipado | try/catch tipado con variables seguras | Alineados |

## 5. Cambio aplicado en Test Prep
Se consolida el refactor. El código actual en `test-prep.ts` es el correcto y estandariza el manejo de IA con el resto de la plataforma.

## 6. Estado DOCX/exportaciones
Las exportaciones a DOCX no fueron afectadas, ya que operan sobre el estado guardado de la BD (`blueprint_ready` o `generated`) a través de funciones separadas como `exportTestPrepDocumentDocx` que están intactas.

## 7. Seguridad
- Las variables de entorno son manipuladas correctamente.
- No se expone la API Key.
- No se implementó `createServiceClient` exponiendo RLS de forma insegura.
- No hubo hardcoding de secretos (`sk-`, `AIza`).

## 8. Validaciones
- `npm run lint`: OK (warnings habituales).
- `npx tsc --noEmit`: OK (0 errores).
- `npm run build`: OK.

## 9. Decisión final
Se decide **consolidar el cambio**, haciendo un commit formal del refactor bajo el mensaje `"fix: align test prep AI JSON generation"`. Esto cierra la característica huérfana y permite una base técnica homogénea para la siguiente gran arquitectura.

## 10. Próximo paso recomendado
Dado que el `working tree` ha quedado absolutamente limpio y los cambios de Test Prep están cerrados y documentados, el proyecto está 100% en condiciones de **iniciar la migración PROFEA+ 16.x**, empezando con **PROMPT 16.1** para ocultar visualmente las referencias a créditos y planes.
