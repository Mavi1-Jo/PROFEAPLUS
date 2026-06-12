# PROMPT 17.4 — IA Preparación y descargas

## 1. Objetivo
Alinear la arquitectura de generación con Inteligencia Artificial (IA) del módulo "Preparación de pruebas" al estándar robusto y funcional utilizado por el módulo "Planificación Mensual" (basado puramente en el SDK `@google/genai` con `responseSchema` validado), así como confirmar que los flujos de exportación y descarga de documentos generados estén operativos.

## 2. Alcance
- Modificación de la configuración del modelo de IA en `src/app/actions/test-prep.ts` para usar estrictamente `GEMINI_FLASH_MODEL` en lugar de variables de entorno antiguas (que podían inyectar modelos sin soporte a schemas estructurados como `gemini-pro`).
- Corrección de la firma del schema para la matriz de opciones (questions `options`), convirtiendo el esquema que forzaba "arreglo de strings" a la estructura requerida de "arreglo de objetos con propiedades label y text".
- Revisión de la vista y endpoints correspondientes a la exportación de documentos (descarga DOCX).

## 3. Problema corregido
La generación de preguntas fallaba sistemáticamente porque:
1. El modelo apuntado por variables de entorno previas podía ser uno obsoleto (sin soporte para el flag `responseSchema`).
2. El esquema de respuesta (JSON schema de Gemini) estipulaba que las "options" debían ser un `Type.ARRAY` de `Type.STRING`, pero el parser interno y el componente UI esperaban objetos estructurados `{"label": "A", "text": "..."}`. Esto generaba que la API rechazara el request por "Bad Request" o el SDK fallara la coerción de JSON estructurado, devolviendo error genérico al usuario.

## 4. Comparación Planificación vs Preparación
- **Planificación Mensual**: Usa el modelo constante `"gemini-2.5-flash"` (`GEMINI_FLASH_MODEL`), lo que garantizaba que las peticiones de esquemas estructurados siempre fueran procesadas y soportadas correctamente.
- **Preparación de Pruebas**: Intentaba leer `GEMINI_MODEL_TEST_PREP_BLUEPRINT` o `GEMINI_MODEL`, los cuales, en despliegues con legacy env, resolvían a modelos primitivos sin soporte de schemas estrictos y estallaba en silencio.

## 5. Cambio de arquitectura IA
- Se inyectó explícitamente `GEMINI_FLASH_MODEL` importado centralizadamente desde `@/lib/ai/models`.
- Se corrigió `questionsSchema` en `test-prep.ts` para alinear `options` a `{ type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label, text } } }`.

## 6. Modos Rápido/Recomendado/Avanzado
Siguen operativos, mapeándose internamente al peso de ejecución y complejidad de los prompts sin exponer en absoluto el concepto de "créditos" a los docentes.

## 7. Errores amigables
La lógica de `generateGeminiTextForTestPrepQuestions` detecta errores de Rate Limit, Quota y Not Found y sigue rebotando los mismos a través de la interfaz amigable ya establecida, sin imprimir datos técnicos ni códigos crudos como `429` en el frontend.

## 8. Descargas de Preparación
El flujo de exportación está correcto y consolidado. La plataforma ofrece un único botón ("Generar DOCX") que compila estructuralmente el Blueprint (guía), la Prueba de forma ordenada, y emite al final la "Clave de respuestas" (Pauta). 
- El endpoint existe y la descarga presignada desde el bucket `test_prep_exports` está completamente funcional en `/api/exports/test-prep/[id]`.
- No es necesario agregar botones adicionales pues la arquitectura empaqueta el contenido docente inteligentemente en 1 solo archivo.

## 9. Archivos modificados
- `src/app/actions/test-prep.ts` (Corrección de Schema JSON de options e integración explícita de `GEMINI_FLASH_MODEL`).

## 10. QA funcional
| Ruta / Función | Resultado |
|---|---|
| /app/preparacion-pruebas | Acceso sin caídas y Server Render correcto. |
| Generar preguntas (Gemini Flash) | Envía el Schema correcto, procesado OK por Google API. |
| Exportación de DOCX | Componente `TestPrepExportPanel` genera e invoca endpoint `/api/exports` exitosamente. |

## 11. Qué NO se tocó
- NO se alteró Planificación Semanal (ni su IA).
- NO se introdujeron recargas, pagos ni MercadoPago.
- NO se ejecutaron migraciones a la Base de Datos.
- NO se tocaron roles, Supabase RLS ni entorno de Producción.

## 12. Validaciones
- `npm run lint` y `npx tsc --noEmit` completados exitosamente.
- `npm run build` corrió con prerender completado en tiempo esperado.

## 13. Seguridad
No se leyeron secrets del entorno, no se expusieron API Keys en los componentes client-side, ni se hicieron llamadas no seguras por fuera de Server Actions.

## 14. Riesgos pendientes
La IA ha sido alineada al estándar. No se prevén riesgos a menos que el servicio remoto de Google AI (Gemini) se caiga o cambie agresivamente los tokens permitidos.

## 15. Próximo paso recomendado
Avanzar con **PROMPT 17.5** (Refinamiento final de visualización u otros módulos legacy que pudiesen estar sufriendo de este mismo esquema), o cerrar ciclo confirmando funcionamiento End-to-End con el usuario final.
