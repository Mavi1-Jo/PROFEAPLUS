# PROMPT 20.2 — Optimización de Safe Context para reducir payload IA

## 1. Objetivo
Reducir el tamaño y costo del payload IA al enviar prompts a Gemini, eliminando campos de interfaz de usuario, valores nulos y claves irrelevantes, sin comprometer en absoluto la seguridad del docente, los datos sensibles o la calidad de la respuesta IA.

## 2. Alcance
Integración del utilitario `compactSafeContext` en todos los constructores de contexto y actions que llaman al `runAiGateway`. 

## 3. Principio de diseño
El payload seguro de IA es interceptado en el último paso antes de ser serializado (o inyectado al prompt literal) para descartar eficientemente toda metadata innecesaria. La compactación no muta la experiencia del docente, y sigue políticas explícitas de preservación de PII y contextos clave.

## 4. Orden de seguridad validado
Se verificó que el flujo cumple:
1. Input docente completo
2. Data Safety Check (`checkFreeTextDataSafety`)
3. Si `shouldBlock = true` -> abortar con error rojo y explicativo.
4. Si `shouldBlock = false` -> generar el Safe Context.
5. Aplicar `compactSafeContext` para optimizar bytes.
6. Enviar a `runAiGateway`.

Se garantiza que ningún PII es truncado por la compactación antes de la evaluación de Data Safety Check.

## 5. Inventario por módulo
- **Comunicaciones (`message-safe-context`)**: Optimizado.
- **Reportes (`report-safe-context`)**: Optimizado.
- **Evaluaciones/Test Prep (`evaluation-safe-context`)**: Optimizado tras el análisis de seguridad de texto libre.
- **Documentos Institucionales (`institutional-document-safe-context`)**: Optimizado después del chequeo del texto libre.
- **Resumen Semanal (`weekly-summary-safe-context`)**: Optimizado después del análisis de logros, riesgos y alertas.
- **Planificación Mensual (`monthly-planning-safe-context`)**: Optimizado tras sanitizar la información general y contenido de las clases.
- **Memoria Pedagógica (`memory-safe-context`)**: El historial se verifica contra seguridad en texto plano primero, luego se compacta para evitar fuga de campos de metadata y optimizar token limits.
- **Reforzamiento (`reinforcement`)**: Integrado al momento de armar el `ai-safe-payload`.
- **Banco de Preguntas (`question-bank`)**: Se aplica a los parámetros descriptivos de la pregunta.

## 6. Campos eliminados o compactados
- Claves asociadas a UI o depuración: `teacherMessage`, `uiMessage`, `safeModeNotice`, `notice`, `descriptionForTeacher`, `toastMessage`, `debug`, `raw`, `originalText`.
- Claves con PII cruda: `studentName`, `guardianName`, `email`, `phone`, `rut`, `studentId`, `courseId`, `institutionId`, `userId`.
- Objetos o arrays completamente vacíos (ej. `[]` o `{}`).
- Textos de contenido excesivamente largos (>3000 chars por campo, agregando prefijo "Truncado").

## 7. Campos preservados para calidad
Existen campos clave que nunca se truncan o descartan, asegurando el desempeño de la IA:
`teacherReviewRequired`, `subject`, `level`, `objective`, `outputType`, `rubric`, `learningNeed`, `strengths`, `needs`, `constraints`, `studentAlias`.

## 8. Medición estimada de reducción local
Mediante pruebas automatizadas de regresión se comprobó un ahorro valioso en el payload enviado al LLM:
- Case 1 (UI-only fields): 133 chars -> 16 chars (88.0%)
- Case 2 (Campos vacíos): 60 chars -> 16 chars (73.3%)
- Case 3 (Metadata debug): 88 chars -> 16 chars (81.8%)
- Case 4 (Arrays vacíos en Monthly Plan): 46 chars -> 16 chars (65.2%)
- Case 5 (Preservación de rubric vital): 86 chars -> 73 chars (15.1%)

## 9. Garantía de experiencia docente
La UI mantiene consistencia; los flujos son los mismos y el docente sigue percibiendo sus resultados completos, amigables y con requerimiento de revisión mandatoria.

## 10. Garantía de seguridad
La compactación preserva el alias seguro del estudiante sin exponer identidad real a la IA. Data Safety Check evalúa los datos y campos antes de ser compactados, por ende detecta cualquier infracción. La compactación opera de manera determinista evitando que PII "escapen" hacia la IA de manera silenciosa si es que no fueron capturadas en los checks por algún input manual accidental.

## 11. Tests
1. Ejecución íntegra de `compact-safe-context.test.ts` con cobertura de reducción y preservación.
2. Ejecución de `data-safety-check.test.ts` que valida el rechazo ante la presencia de datos médicos/judiciales, confirmando que se ejecuta en el orden correcto.

## 12. Auditoría de no filtración
Revisados módulos locales buscando que:
- `studentName`, `rut`, `email`, `phone` no pasen directamente.
- `teacherMessage`, `uiMessage` no formen parte del prompt hacia la IA.

## 13. Auditoría de copy prohibido
No se ha incluido ni expuesto al docente el lenguaje técnico o comercial relacionado con "riesgo cero", "barrera hermética", "tokens", "costos", "Gateway", "Supabase", "Gemini", "créditos" o "saldo". 

## 14. Seguridad operacional
- Sin tocar Supabase Remoto / Producción.
- Sin alterar mercado de pagos, límites o planes.
- Ningún secret ha sido impreso en terminales públicas o local env.

## 12. Riesgo residual

- Nivel: Bajo y controlado.
- No se declara riesgo cero ni riesgo nulo.
- No se declara barrera hermética.
- La compactación reduce campos innecesarios del payload IA sin modificar la UI docente ni debilitar los bloqueos rojos.
- El riesgo residual queda acotado a cambios futuros de módulos que agreguen campos nuevos sin pasar por `compactSafeContext`, cambios de nombres de campos no cubiertos por tests, o compactación excesiva si se amplían reglas sin pruebas por operación.
- Mitigación: mantener tests de campos críticos, QA visual, pruebas de Data Safety Check y revisión periódica de payloads seguros.

## 16. Conclusión
La compactación mejora el uso del Gateway de IA y el modelo final al prescindir de peso muerto, garantizando que todo control de seguridad opera en primer lugar y no es mitigado o anulado. 

## 17. Próximo paso recomendado
Completar 19.5 — Smoke test real desde Vercel Preview contra Supabase STAGING para confirmar inserción efectiva de métricas IA antes de cualquier push, Pull Request a main o despliegue Production.
