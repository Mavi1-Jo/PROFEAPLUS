# PROMPT 19.0 — Optimización AI Safety, costos, latencia y provider gateway

## Metodología para recalcular límites

1. Medir por operación:
   - tokens input estimados
   - tokens output estimados
   - costo estimado USD
   - latencia ms
   - tasa de bloqueo safety
2. Calcular costo promedio por modo IA:
   - Rápido
   - Recomendado
   - Avanzado
3. Definir margen de seguridad:
   - 25% a 40% adicional por variabilidad
4. Recalcular:
   - límite plan gratuito
   - límite plan pago
   - fair use interno
5. No usar prompts crudos para analítica.

## Impacto Esperado
- **Impacto esperado en tokens**: La compactación de `safety-instructions.ts` reducirá el tamaño del system prompt, disminuyendo el número de input tokens por cada request. La estimación de tokens nos permitirá ajustar esto de forma iterativa y segura.
- **Impacto esperado en latencia**: El AI Provider Gateway encapsula la llamada nativa, agregando un timestamp de latencia sin overhead. La latencia total mejorará en operaciones gracias a prompts más ajustados.
- **Impacto esperado en costos serverless**: Minimal, dado que el gateway no es persistente y las llamadas siguen ejecutándose en el mismo edge function/lambda.
- **Impacto esperado en base de datos**: Nulo. Las métricas no se persisten en base de datos todavía. Están listas para ser ingestadas por un servicio de analíticas o Supabase cuando se aplique una migración segura futura.
- **Cómo mejorar utilidad**: Monitorizar en logs qué tipo de documentos o acciones generan fallos, basándonos en metadata (latencyMs) y reajustando la instrucción centralizada en vez de refactorizar archivo por archivo.
- **Cómo habilitar multi-modelo a futuro**: `provider-gateway.ts` actualmente restringe las opciones a `gemini`. En el futuro, agregar OpenAI/Claude consistirá en expandir el switch en `runAiGateway` instanciando sus respectivos SDKs y proveyendo sus API Keys, garantizando que todos los proveedores respondan a la interfaz `AiGatewayResponse`.
