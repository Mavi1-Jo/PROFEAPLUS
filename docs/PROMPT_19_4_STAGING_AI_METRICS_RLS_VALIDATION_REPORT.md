# PROMPT 19.4 — Aplicación STAGING de ai_gateway_metrics y validación RLS

## 1. Objetivo

Aplicar la migración `ai_gateway_metrics` exclusivamente en Supabase STAGING y validar estructura, RLS, policies, constraints, ausencia de campos prohibidos y limpieza de datos de prueba.

## 2. Alcance

- Supabase STAGING: `giasausvuiyuygmiriyn`
- Supabase Production prohibido: `pajhtlpltxbaobkuxajm`
- Migración aplicada manualmente por Jorge desde SQL Editor.
- No se usó `supabase db push`.
- No se tocó Production.
- No se modificaron límites, cobros, planes ni MercadoPago.

## 3. Commit base

- Commit base: `a44fb41 feat: persist secure best-effort AI metrics to supabase`
- Rama: `release/pilot-candidate-18-7`

## 4. Confirmación STAGING

- URL confirmada visualmente: `project/giasausvuiyuygmiriyn/sq`
- Production `pajhtlpltxbaobkuxajm`: no abierta/no tocada.

## 5. Migración aplicada

| Check | Resultado |
|---|---|
| Pre-check tabla | `existing_table = null` |
| Aplicación SQL | `Success. No rows returned` |
| Tabla creada | `ai_gateway_metrics` |
| Método | SQL Editor manual en STAGING |
| `supabase db push` | No usado |
| Production | No tocada |

## 6. Estructura e índices

| Índice | Estado |
|---|---|
| `ai_gateway_metrics_created_at_idx` | Presente |
| `ai_gateway_metrics_operation_created_idx` | Presente |
| `ai_gateway_metrics_pkey` | Presente |
| `ai_gateway_metrics_user_created_idx` | Presente |

## 7. Campos prohibidos ausentes

La query refinada de campos prohibidos devolvió `0 filas`.

No existen columnas para:

- prompts
- safe/system prompt
- raw output
- output text
- response text
- studentId
- studentName
- guardian data
- teacherDisplayName
- RUT
- email
- phone
- documents
- courseId
- institutionId

`teacher_review_required` se considera permitido porque es un flag técnico de seguridad, no un dato personal del docente.

## 8. RLS y policies

| Check | Resultado |
|---|---|
| RLS habilitado | Sí |
| Select own | Activo |
| Insert own | Activo |
| Public select | No existe |
| Public update/delete | No existe |

Policies validadas:

- `Users can insert own ai gateway metrics`
- `Users can view own ai gateway metrics`

## 9. Tests RLS

| Test | Resultado |
|---|---|
| Insert own permitido | `own_rows_visible = 1` |
| Insert other user bloqueado | Error `42501` por RLS |
| Select own-only | Solo fila del user `11111111-1111-1111-1111-111111111111` |

## 10. Tests constraints

| Test | Resultado |
|---|---|
| Provider `openai` bloqueado | Error `23514`, constraint `ai_gateway_metrics_provider_allowed` |
| Tokens negativos bloqueados | Error `23514`, constraint `ai_gateway_metrics_tokens_non_negative` |

## 11. Limpieza datos de prueba

| Check | Resultado |
|---|---|
| `rls_test_19_4%` restantes | 0 |
| `constraint_test_%` restantes | 0 |
| Limpieza manual necesaria | No |

## 12. Seguridad operacional

- Supabase STAGING tocado: Sí, exclusivamente `giasausvuiyuygmiriyn`.
- Supabase Production tocado: No.
- Migraciones remotas Production: No ejecutadas.
- MercadoPago: No tocado.
- Vercel Production: No tocado.
- Push: No realizado.
- Secrets impresos: No.

## 13. Impacto en producto

- No se cambiaron límites.
- No se cambiaron cobros.
- No se cambiaron planes.
- No se activaron providers nuevos.
- Gemini sigue siendo el único provider permitido para métricas.
- La tabla queda lista para recibir métricas técnicas seguras desde Preview/Staging.

## 14. Riesgo residual

- Nivel: Bajo y controlado para piloto técnico.
- No se declara riesgo cero.
- Riesgo residual principal: errores futuros de migración, cambios posteriores en policies/RLS, cambios de helper que intenten persistir campos prohibidos o conexión accidental de Preview a entorno incorrecto.
- Mitigación: mantener auditorías de campos, RLS, logs seguros y confirmación visual de entorno antes de cualquier operación remota.

## 15. Conclusión

La migración `ai_gateway_metrics` fue aplicada correctamente en Supabase STAGING `giasausvuiyuygmiriyn`. La tabla tiene RLS habilitado, policies owner-only, constraints de provider/tokens, índices esperados, ausencia de campos prohibidos y pruebas RLS/constraints exitosas.

## 16. Próximo paso recomendado

Validar un smoke test desde Vercel Preview conectado a STAGING para confirmar inserción real de una métrica generada por una acción IA segura.
