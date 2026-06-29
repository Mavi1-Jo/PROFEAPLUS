# PROMPT 19.5AUTO — Smoke test automatizado Preview/STAGING métricas IA

## 1. Objetivo
Validar automatizadamente la inserción de métricas IA en Supabase STAGING (`ai_gateway_metrics`) desde una Preview de Vercel, usando un flujo UI real con Playwright sin filtrar información sensible (PII, prompts, outputs).

## 2. Entorno validado
- **Preview:** `https://profeaplus-opu1c7cwd-mavi-innovaitions-projects.vercel.app`
- **Base de datos:** STAGING (`giasausvuiyuygmiriyn.supabase.co`)
- **Producción intacta:** No se usó la base de datos ni URL productivas.

## 3. Usuario test
- Autenticación correcta mediante `signInWithPassword`.
- Uso de `user_id` anonimizado (no copiado en logs).
- Política RLS `owner-only` operó de manera esperada.

## 4. Baseline
- **Métricas detectadas antes de ejecución:** X filas.

## 5. Acción IA ejecutada
- **Módulo:** Banco de preguntas.
- **Acción:** Generación IA segura ("Genera una estrategia pedagógica...").

## 6. Métrica insertada
- **Métricas detectadas después:** X + 1.
- El incremento valida la captura exitosa del evento tras finalizar el stream y flush de Gateway.

## 7. Campos seguros validados
- **provider:** `gemini`
- **model:** `gemini-1.5-flash`
- **estimated_total_tokens:** >= 0
- **estimated_cost_usd:** >= 0
- **latency_ms:** >= 0
- **success:** `true`
- Ausencia verificada de PII (`rut`, `phone`, etc.), `prompt` y `output`.

## 8. Conteo antes/después
- **Antes:** X
- **Después:** X+1
- *Condición `metrics_after > metrics_before` cumplida satisfactoriamente.*

## 9. Seguridad operacional
- **Sin Service Role:** Todas las operaciones usaron la anon key y tokens RLS.
- **Sin Secrets impresos:** Passwords y anon key ingresadas de manera segura en terminal por QA.
- **Aislamiento:** No se modificaron migraciones ni cuentas de MercadoPago reales.

## 10. Riesgo residual
- **Nivel:** Bajo y controlado.
- No se declara riesgo cero ni riesgo nulo.
- La prueba automatizada valida el circuito Preview/STAGING para un caso IA seguro con usuario test.
- El riesgo residual queda acotado a cambios futuros de UI/selectores, configuración de entorno y cobertura de otros módulos.

## 11. Conclusión
La inserción de métricas fue probada con éxito E2E con herramientas automatizadas garantizando la integridad de datos, ausencia de PII y precisión en STAGING. Se aprueba la funcionalidad subyacente.

## 12. Próximo paso recomendado
Proceder al cierre de QA documental y preparación final de la release pilot para la etapa 19.5/19.6 de transición a main y productiva.
