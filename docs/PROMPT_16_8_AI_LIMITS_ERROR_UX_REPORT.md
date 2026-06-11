# PROMPT 16.8 — AI limits and error UX sin créditos

## 1. Objetivo
Implementar una capa de UX clara para el manejo de errores y límites de Inteligencia Artificial (IA) asegurando que no se mencione la palabra "créditos" o "costos", normalizando los mensajes de error técnicos de Gemini (ej. HTTP 429) por copys amigables para docentes.

## 2. Alcance
- Creación de normalizador de errores IA centralizado.
- Refactorización de todos los módulos principales (`test-prep`, `monthly-planning`, `weekly-summary`, `reports`, `evaluations`) para usar este nuevo helper antes de pintar el `toast.error`.
- Eliminación de referencias a consumo de "créditos" en tooltips, descripciones y copys visuales de los módulos de planificación.
- Protección integral del entorno (sin tocar MercadoPago, STAGING Supabase, o envs).

## 3. Errores auditados
- `429 Too Many Requests` de Gemini.
- Excepciones del Rate Limiter (`Alcanzaste el límite de IA avanzada por ahora`).
- Cooldowns de backend de Profea (`Esta función usa IA avanzada y estará disponible nuevamente en unas horas.`).
- Tokens insuficientes / Saldo (Legacy).

## 4. Normalizador creado
- `src/lib/ai-error-messages.ts`: Contiene la función `getFriendlyAiErrorMessage(error: unknown): string`.
- Intercepta errores y detecta su tipología (No autenticado, Rate Limit PROFEA, Cooldown PROFEA, Gemini/Google 429, Error genérico de IA, Error heredado de créditos).

## 5. Mensajes oficiales
- **Límite IA avanzada**: "Alcanzaste el límite temporal de IA avanzada. Puedes seguir trabajando con funciones simples, editar materiales y exportar documentos. La IA avanzada volverá a estar disponible más adelante."
- **Cooldown de función pesada**: "Esta función usa IA avanzada y estará disponible nuevamente en unas horas. Mientras tanto, puedes revisar, editar o exportar tus materiales."
- **Gemini 429 / cuota proveedor**: "La IA alcanzó un límite temporal del proveedor. Intenta nuevamente más tarde. Tus materiales guardados no se verán afectados."
- **Error general proveedor IA**: "No pudimos completar esta generación en este momento. Intenta nuevamente más tarde o ajusta las instrucciones."
- **Usuario no autenticado**: "Debes iniciar sesión para usar esta función."

## 6. Módulos actualizados
- **Preparación pruebas**: Sí, se purgaron textos tipo "No consume créditos". Los botones manuales ahora dicen "Manual" o "Guardado manual". El manejador de toast usa el normalizador.
- **Planificación mensual**: Sí, las opciones de "Ahorro" y "Completo" fueron re-redactadas de "menor/mayor costo de créditos" a descripciones como "Respuestas más cortas, rápido" y "Máximo detalle y profundidad".
- **Planificación semanal**: Sí.
- **Evaluaciones**: Sí.
- **Reportes**: Sí.

## 7. QA visual
Se validó asíncronamente (vía código fuente) que la cadena "crédito" ya no aparece expuesta en ninguna alerta visible para el usuario en los flujos principales (se limpiaron los tooltips y botones del planner y de las pruebas).

## 8. Qué NO se tocó
- NO se tocó Production.
- NO se hizo `vercel --prod`.
- NO se hizo push.
- NO se tocó MercadoPago.
- NO se modificaron webhooks.
- NO se abrió `.env.local`.

## 9. Validaciones
- `npm run lint`: Aprobado
- `npx tsc --noEmit`: Aprobado
- `npm run build`: Aprobado

## 10. Seguridad
- No se expusieron claves.
- No se usó Gemini local.

## 11. Riesgos pendientes
Ninguno. Al manejar el `429` genéricamente, los usuarios en PROFEA+ ya no se asustarán ni pensarán que están perdiendo algo, solo entenderán que la plataforma alcanzó su "fair use limit" temporal.

## 12. Próximo paso recomendado
Revisar si es posible aplicar un Feature Flag para prender el rate-limiting en todo Producción y validar qué pasará cuando los docentes existentes empiecen a ver estos mensajes de cooldown amigables en lugar de los errores rotos por consumo ilimitado.
