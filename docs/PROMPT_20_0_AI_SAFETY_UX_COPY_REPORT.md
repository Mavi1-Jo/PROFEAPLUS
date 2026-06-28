# PROMPT 20.0 — UX/copy de AI Safety

## 1. Objetivo
Mejorar la experiencia visual y textual de AI Safety (Modo Seguro, Borrador Editable, Revisión Docente Requerida) para que el docente entienda claramente el funcionamiento y resguardo de privacidad, sin usar un lenguaje alarmista, técnico o confuso.

## 2. Alcance
- Componente base `SafeModeNotice`.
- Todos los módulos principales que usan `SafeModeNotice` y consumen la IA (Planificación, Mensajes, Pruebas, Reforzamiento, Documentos, Informes, etc.).
- Sin alterar: Lógica de IA, Supabase (Staging/Production), métricas, logs, cobros o MercadoPago.

## 3. Componentes revisados
- `src/components/ai-safety/safe-mode-notice.tsx`
- `src/components/grading/assessment-wizard.tsx`
- `src/components/institutional-documents/generate-institutional-document-button.tsx`
- `src/components/messages/message-wizard.tsx`
- `src/components/monthly-planning/monthly-plan-adjust-material-form.tsx`
- `src/components/monthly-planning/monthly-plan-analyze-button.tsx`
- `src/components/monthly-planning/monthly-plan-generate-material-button.tsx`
- `src/components/reinforcement/generate-reinforcement-button.tsx`
- `src/components/reports/report-wizard.tsx`
- `src/components/test-prep/test-prep-blueprint-generate-button.tsx`
- `src/components/test-prep/test-prep-generate-questions-button.tsx`
- `src/components/weekly-summary/generate-weekly-summary-button.tsx`

## 4. Copy anterior vs copy nuevo
**Anterior:** Mostraba a menudo un semáforo largo (verde, amarillo, rojo) con instrucciones completas en cada pantalla, usando términos como "IA, alias seguro", etc., que sobrecargaban la interfaz.  
**Nuevo:** Se usa el nuevo sistema compacto con variantes de color (green, yellow, red, neutral) e iconos (ShieldCheck, Info, AlertTriangle) enfocando en mensajes de una línea y destacando "Borrador con IA" y "Revisión docente requerida".

## 5. Módulos verdes
Se les asignó la variante `green`:
- `test-prep-blueprint-generate-button.tsx`
- `test-prep-generate-questions-button.tsx`
- `monthly-plan-adjust-material-form.tsx`
- `monthly-plan-analyze-button.tsx`
- `monthly-plan-generate-material-button.tsx`

## 6. Módulos amarillos
Se les asignó la variante `yellow`:
- `weekly-summary-generate-weekly-summary-button.tsx`
- `reports/report-wizard.tsx`
- `reinforcement/generate-reinforcement-button.tsx`
- `messages/message-wizard.tsx`
- `institutional-documents/generate-institutional-document-button.tsx`
- `grading/assessment-wizard.tsx`

## 7. Casos rojos
La variante `red` se integró en el componente `SafeModeNotice` y está lista para ser consumida lógicamente en flujos que bloquean peticiones o fallan por PII/contenido sensible (se utilizará automáticamente donde esté implementada la lógica roja de safety en siguientes iteraciones).

## 8. Cambios de UX
- Menos texto, UI más directa con diseño en colores pastel suaves.
- Supresión de detalles técnicos o de base de datos en la UI de docente.
- "Revisión docente requerida" aparece explícitamente y visible como mandato en amarillo/verde/neutral.

## 9. Términos corregidos
- Se omitió "anonimización" engañosa en la UI general, adoptando el enfoque de "proteger datos personales".
- Ausencia de promesas de "riesgo cero".

## 10. Validaciones técnicas
- `npm run lint`: Cero errores.
- `npx tsc --noEmit`: Exitoso.
- `npm run build`: Exitoso (Next.js 16.1.6).

## 11. Auditoría de copy prohibido
- "anonimización" visible: No encontrado (sólo legal/métricas internas).
- "riesgo cero/nulo" visible: No encontrado.
- tokens/costos visibles: No encontrado.
- Supabase/Gateway/provider/Gemini visibles al docente: No encontrado.
- créditos/saldo/recargas visibles: Ocultos/Legacy (sólo billing backend).

## 12. Seguridad operacional
- Supabase remoto: No tocado.
- Migraciones: No ejecutadas.
- MercadoPago: No tocado.
- Production: No tocada.
- Push: No realizado.
- Secrets impresos: Ninguno.

## 13. Riesgo residual

- Nivel: Bajo y controlado.
- No se declara riesgo cero ni riesgo nulo.
- No se modificó la lógica IA, el Gateway, Supabase, métricas, límites, cobros, planes ni MercadoPago.
- El riesgo residual queda acotado a aspectos de UX: interpretación del copy, consistencia entre módulos, contraste visual y validación en distintos tamaños de pantalla.
- Mitigación: revisar visualmente la Preview, validar que los textos sean claros para docentes y mantener la revisión docente requerida en los módulos sensibles.

## 14. Conclusión
El componente de notificaciones de IA es ahora más ligero, amigable, transparente y correcto en términos de compliance técnico (sin sobreprometer sobre "anonimización" total ni asustar al docente). Se integró impecablemente con toda la app.

## 15. Próximo paso recomendado
Proceder con el despliegue del release pilot-candidate-18-7 a QA/Main para que se puedan correr pruebas manuales completas (E2E) con este nuevo Copy.
