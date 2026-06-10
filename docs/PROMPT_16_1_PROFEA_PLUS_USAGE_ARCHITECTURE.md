# PROMPT 16.1 — Arquitectura definitiva PROFEA+ sin créditos visibles

## 1. Resumen ejecutivo
PROFEA migra de un sistema transaccional visible (compra y consumo de créditos IA) a un modelo de suscripción premium centrado en el uso de la plataforma. Se elimina toda interfaz de usuario que mencione "saldo", "créditos" o "recargas". Se consolida un único plan de pago (PROFEA+) y un plan gratuito de prueba (Free). Internamente, el sistema pasa a gestionar límites diarios y semanales mediante el concepto de "Capas de IA" (Avanzada, Estándar, Continuidad), asegurando la viabilidad económica del producto sin fricción cognitiva para el docente.

## 2. Decisión comercial definitiva
La plataforma operará bajo dos planes exclusivos:
- **Profe A+ Free**: Trial perpetuo controlado. Permite probar el flujo de valor real de la plataforma pero con límites estrictos. Usa IA estándar/básica por defecto.
- **PROFEA+**: Único plan de suscripción de pago (USD 22/mes). Otorga acceso ilimitado a funcionalidades de la plataforma con cuotas generosas de IA Avanzada y un modo de Continuidad (uso justo) infinito para operaciones de menor carga.

## 3. Qué se elimina del modelo anterior
- Visualización del "saldo" de créditos (AiCreditsBar, AiCreditsDetailDialog).
- Textos y botones que insten a "comprar créditos" o "recargar".
- Modal de confirmación de "Costo estimado X cr" previo a las generaciones (se reemplaza por simple UX de procesamiento).
- Comercialización de planes "Aula", "Avanza" y "Potencia".
- Flujo de Checkout para recargas one-shot (`recharge_*`).

## 4. Qué se mantiene temporalmente por compatibilidad
- **Supabase Backend**: Las tablas `credit_wallets`, `credit_ledger` y `ai_operation_catalog` no se borran en las primeras fases. Se usarán silenciosamente para auditoría y medición de costos ocultos.
- **`runWithAiCredits`**: La función wrapper se mantiene temporalmente pero debe refactorizarse para ignorar el límite de saldo en el caso de los usuarios "PROFEA+" hasta que sea reemplazada por `runWithProfeaUsage()`.
- **Usuarios Legacy**: Perfiles en BD con planes "aula", "avanza" y "potencia" mantendrán su acceso al nivel equivalente de PROFEA+ hasta la expiración o migración de su suscripción.

## 5. Plan Free definitivo
**Nombre visible:** Profe A+ Free
**Objetivo:** Permitir que docentes prueben el valor de la plataforma bajo uso justo, sin dar margen a abuso de IA.
**Límites recomendados:**
- 1 Curso / 30 Alumnos.
- 5 Generaciones IA diarias / 25 mensuales.
- 1 Planificación mensual al mes / 2 Planificaciones semanales.
- Historial de 30 días / 5 Share links.
- Modelos IA: Flash-Lite o equivalentes baratos.
*(Nota: Incentiva al upgrade directo mediante muros de pago en la cuota límite, no pidiendo recargas).*

## 6. Plan PROFEA+ definitivo
**Nombre visible:** PROFEA+
**Precio:** USD 22 / mes
**Beneficios incluidos:**
- Cursos y alumnos ilimitados (uso razonable).
- Planificación, evaluaciones y exportaciones incluidas bajo límites justos.
- Historial de 12 meses.
- Capas de IA avanzadas.

## 7. Sistema de uso sin créditos visibles
Se adopta una UX enfocada en **disponibilidad** en lugar de **moneda**.
- Vocabulario: Uso IA, IA avanzada, Límite diario, Disponible nuevamente en...
- Regla inquebrantable: Las exportaciones (DOCX, PDF), descargas, modo de visualización, share links y la edición manual de documentos **no deben consumir límites de IA** y siempre estarán disponibles.

## 8. Capas IA: avanzada, estándar y continuidad
- **IA Avanzada**: Para operaciones críticas y complejas (Planificación mensual desde cero, preparación de pruebas, informes complejos).
  - *Límites sugeridos:* 25–35 usos/día, 100–140/semana.
- **IA Estándar**: Fallback automático (degradación) cuando se agota la avanzada. Para ajustes de texto, actividades simples y resúmenes.
  - *Límites sugeridos:* 80–120 usos/día, 300–500/semana.
- **Modo Continuidad**: Siempre disponible para usuarios de pago. Operaciones ultra básicas o de edición manual. Usa modelos extremadamente baratos (ej. Gemini Flash-Lite).

## 9. Cooldown para tareas pesadas
Para proteger los costos y la infraestructura, operaciones extremadamente demandantes (ej. generar una planificación mensual completa desde cero masivamente) aplicarán un **cooldown** temporal de 3 a 6 horas tras un uso intensivo, impidiendo el spam de requests. Durante el cooldown, el usuario puede seguir usando la plataforma para otras tareas.

## 10. Pesos internos invisibles
Se mantiene el monitoreo de uso internamente a través de un sistema de pesos.
| Acción | Capa por defecto | Peso interno |
|---|---|---:|
| Reescribir texto / generar actividad simple | Estándar | 1 |
| Generar 5 preguntas simples | Estándar | 1 |
| Rúbrica simple | Estándar | 2 |
| Evaluación / Prep. prueba completa | Avanzada | 4 |
| Planificación semanal | Avanzada | 3 |
| Planificación mensual | Avanzada | 6 |
| Exportar / Descargar / Ver | No IA | 0 |

## 11. Router inteligente de modelos IA
Se diseñará una función de enrutamiento (`resolveAiModelForTask`) que asigne dinámicamente el modelo según el plan, tarea y cuota actual:
| Tarea | Modelo ideal | Fallback | Bloqueo |
|---|---|---|---|
| Texto/Actividad simple | Flash-Lite | Flash-Lite | No |
| Preguntas simples | Flash/Flash-Lite | Flash-Lite | No |
| Preparación prueba / Eval. | Flash | Flash-Lite | Parcial |
| Planificación semanal | Flash/Pro selectivo | Flash/Limitada | Sí (Cooldown) |
| Planificación mensual | Flash/Pro selectivo | No (Esperar) | Sí (Cooldown) |

*El uso de modelos Pro debe ser residual y muy selectivo (5-10% del tráfico).*

## 12. UX y mensajes al usuario
- **Usuario Free**: "Estás usando Profe A+ Free. Te quedan X generaciones de IA hoy."
- **PROFEA+ normal**: Oculto. No hay mensaje de límites si la IA avanzada está disponible holgadamente.
- **Degradación**: "Alcanzaste tu límite de IA avanzada por ahora. Puedes seguir usando IA estándar para tareas simples. La IA avanzada volverá en 4h 20m."
- **Cooldown**: "La planificación mensual requiere IA avanzada. Podrás volver a generarla en 4h 20m. Mientras tanto puedes editar o exportar materiales existentes."

## 13. Modelo de datos futuro Supabase
Tablas a implementar progresivamente:
| Tabla propuesta | Propósito | RLS esperado |
|---|---|---|
| `user_entitlements` | Estado del plan y límites absolutos | `auth.uid() = user_id` |
| `ai_usage_events` | Ledger ciego de consumos por tarea | `auth.uid() = user_id` |
| `ai_usage_windows` | Contabilización temporal (ventanas 24h/7d) | `auth.uid() = user_id` |
| `ai_task_limits` | Reglas de rate limiting por tipo de operación | Lectura global (`anon`/`auth`) |
| `feature_cooldowns` | Bloqueos temporales en tiempo real | `auth.uid() = user_id` |

*Las tablas de créditos actuales se mantendrán hasta completar la transición de la data histórica.*

## 14. RLS y seguridad
Se mantienen los estándares estrictos. Toda nueva tabla usará `auth.uid() = user_id` forzando que los usuarios solo puedan interactuar con su propio consumo. El webhook de MercadoPago operará vía `service_role`.

## 15. MercadoPago y suscripción única
- Un solo plan de suscripción (`preapproval`) activo en MercadoPago para "PROFEA+".
- Los IDs de planes anteriores no se eliminarán en MP para no afectar recurrencias vivas, pero no estarán disponibles en Checkout.
- Las URLs de recargas fallarán o redirigirán al home.

## 16. Migración de usuarios legacy
- **Free**: Pasan al nuevo modelo Free con límites de IA por tarea.
- **Aula**: Considerados legacy. Se les mapea lógicamente a PROFEA+ con restricciones o se les respeta la tasa original, ocultando UI.
- **Avanza/Potencia**: Pasan a ser funcionalmente PROFEA+.

## 17. Migración de módulos
Se migrarán las llamadas a `runWithAiCredits` por el nuevo `runWithProfeaUsage()`.
El orden de refactorización backend será:
1. Preparación de pruebas
2. Evaluaciones
3. Planificación semanal
4. Planificación mensual
5. Informes
6. Comunicaciones
7. Exportaciones

## 18. Panel admin de costos
Se incorporará al panel admin (`/app/admin`) una vista con:
- Costo estimado real por usuario.
- Monitoreo de modelos invocados (Flash vs Pro).
- Alarmas por uso abusivo de operaciones de "peso 6".
- Tasas de degradación (cuántos usuarios agotan la IA Avanzada al día).
- Conversión a PROFEA+.

## 19. Riesgos críticos
- **Migración de MP**: Los webhooks vigentes seguirán enviando callbacks para planes viejos. La lógica de webhook debe entender cómo rutear esos pagos hacia el estado "PROFEA+ Legacy".
- **Spike de costos**: Al remover los "créditos como freno", si el router o rate limiter (`user_entitlements`) fallan, un usuario malintencionado podría ocasionar costos exponenciales con Gemini Flash/Pro. El cooldown y la degradación son MANDATORIOS desde el día 1 de activación.

## 20. Plan de prompts 16.2–16.14
| Prompt | Objetivo | Riesgo |
|---|---|---|
| **16.2** | UI Cleanup (Ocultar barras, recargas y saldos). | Bajo |
| **16.3** | UI Checkout (Pasar a un solo plan visible: PROFEA+). | Medio |
| **16.4** | Migrar Webhooks de MP al modelo de plan único/legacy. | Alto |
| **16.5** | Crear tablas `user_entitlements`, `ai_usage_events`, `ai_usage_windows`. | Medio |
| **16.6** | Crear `runWithProfeaUsage()` core con lógica de router y degradación. | Crítico |
| **16.7** | Migrar Preparación de Pruebas y Evaluaciones a la nueva API. | Medio |
| **16.8** | Migrar Planificación (Mensual/Semanal) e implementar Cooldown. | Alto |
| **16.9** | Migrar Informes, Comunicaciones y features menores. | Medio |
| **16.10** | Endurecimiento de seguridad en Rate Limiting (Abuse prevention). | Alto |
| **16.11** | QA General y pruebas de degradación forzada local. | Medio |

## 21. Archivos críticos a tocar
- `src/lib/plans.ts`
- `src/lib/credits.ts` (Eventual reemplazo o deprecación)
- `src/lib/ai-credit-guard.ts` (Modificación de guardia)
- `src/components/ai-credits/*` (Eliminación progresiva)
- `src/app/app/billing/page.tsx`
- `src/app/api/payments/webhook/route.ts`
- Modulos de features (`test-prep.ts`, `monthly-planning.ts`, etc.)

## 22. Tablas críticas a tocar
- `credit_wallets` (Desactivación)
- `subscriptions` (Migración de IDs)
- Nuevas tablas de *Usage*.

## 23. Preguntas pendientes para Jorge
- ¿El cooldown para tareas pesadas debe bloquear por completo la operación, o permitir generar una versión reducida/simplificada?
- ¿Cómo manejaremos comercialmente a los usuarios de "Aula" (plan barato de 7.990) frente al upgrade a 22 USD? ¿Grandfathering perpetuo?

## 24. Recomendación final
Para el Prompt 16.2, aplicar únicamente el **"Blindaje UI"**. Esto implica comentar o eliminar condicionalmente los componentes de React que exponen créditos o recargas, sin modificar todavía las tablas ni las validaciones del backend. Esto permite una transición visual inmediata e inofensiva.
