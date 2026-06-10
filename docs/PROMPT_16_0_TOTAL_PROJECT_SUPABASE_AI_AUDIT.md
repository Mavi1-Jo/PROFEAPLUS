# PROMPT 16.0 — Auditoría total proyecto + Supabase + créditos + planes + IA

## 1. Resumen ejecutivo
El proyecto PROFEA actualmente opera bajo una arquitectura basada en créditos y planes (Aula, Avanza, Potencia). Existen configuraciones de MercadoPago, perfiles y un sistema sólido de créditos en Supabase. El estado general del código y migraciones refleja la preparación para la arquitectura de cobro actual, pero requerirá refactorización para el nuevo plan "PROFEA+ único" (USD 22/mes). El repositorio está limpio sin secretos expuestos.

## 2. Estado git/preflight
- **Rama:** `main`
- **Archivos sensibles trackeados:** Ninguno (no se detectaron credenciales reales expuestas, los falsos positivos correspondían a rutas/parámetros en los nombres de archivo).
- **Working Tree:** Modificación no commiteada en `src/app/actions/test-prep.ts` junto con el directorio ignorado `PROFEA_SAFE_EXPORT_FOR_CHATGPT`.

## 3. Inventario del proyecto
- Proyecto robusto en Next.js App Router.
- Principales dominios cubiertos: auth, ai-credits, pricing, test-prep, monthly-planning, evaluations.
- Componentes y utilidades bien estructurados en `src/lib` y `src/components`.

## 4. Auditoría Supabase por migraciones
| Dominio | Tablas encontradas |
|---|---|
| Auth/perfiles | `profiles`, `style_profiles` |
| Cursos/alumnos | `courses`, `students`, `student_memories` |
| Planificación mensual | `monthly_plans`, `monthly_plan_documents`, `monthly_plan_weeks`, `monthly_plan_materials` |
| Planificación semanal | `weekly_summaries` |
| Preparación pruebas | `test_prep_documents`, `test_prep_questions`, `test_prep_exports`, `test_prep_share_links` |
| Evaluaciones | `evaluations`, `evaluation_students`, `assessment_submissions`, `rubrics`, `assessments` |
| Créditos IA | `credit_wallets`, `credit_lots`, `credit_reservations`, `credit_ledger`, `ai_operation_catalog`, `monthly_credit_grants` |
| Planes/suscripciones | `subscriptions`, `credit_recharge_products`, `credit_recharge_purchases` |
| Admin | `admin_users` |
| Logs/costos | `usage_events`, `system_events`, `monthly_usage_summaries` |

## 5. Auditoría Storage
| Bucket | Público/Privado | Uso | Policies | Riesgo |
|---|---|---|---|---|
| `test-prep-exports` | Privado | DOCX/PDF de pruebas | Firmas, RLS y roles | Alto (rutas firmadas para compartir pueden romper si cambian policies masivas) |

## 6. Auditoría RLS
| Tabla | RLS habilitado | Policies encontradas | Riesgo |
|---|---|---|---|
| Múltiples (ej. `credit_wallets`) | Sí | Policies de selección y modificación basadas en `auth.uid()` | Medio (Requiere ajustes al simplificar la lógica de créditos) |
| `test_prep_share_links` | Sí | Validaciones RPC | Alto (No tocar) |

## 7. Auditoría créditos IA actuales
| Elemento | Estado actual | Riesgo para migración |
|---|---|---|
| Plan Free | Limite prueba (trial) | Alto (Debe convertirse a uso estándar / downgrade mode) |
| Plan Aula | Activo (2000 cred/m) | Alto (Remover visibilidad y uso estricto) |
| Plan Avanza | Activo (6000 cred/m) | Alto (Remover visibilidad) |
| Plan Potencia | Activo (15000 cred/m) | Alto (Remover visibilidad) |
| Recargas | UI y BD preparadas | Alto (Remover o desactivar) |
| Ledger créditos | Activo | Medio (Mantener en backend para auditoría de costos invisibles) |
| Server Actions | Usan `runWithAiCredits` | Crítico (Es el wrapper base de todas las llamadas AI) |

## 8. Auditoría planes y MercadoPago
| Elemento | Estado actual | Archivo/tabla | Riesgo |
|---|---|---|---|
| Checkout | Configurado | `src/lib/plans.ts`, api checkout | Medio (Simplificar al plan PROFEA+) |
| Webhooks | Operativos | Webhook de MP | Alto (Validaciones de `plan_id` actualizadas requeridas) |
| Planes actuales | Aula, Avanza, Potencia | Múltiples | Medio |
| Recargas | Funcionales | Componentes | Alto (Deshabilitar UI) |

## 9. Auditoría IA por módulo
| Módulo | Modelo IA | Provider | Usa JSON schema | Usa créditos | Riesgo |
|---|---|---|---|---|---|
| Planificación mensual | Gemini / Configurable | `@google/genai` | Sí | Sí | Medio |
| Preparación pruebas | Gemini / Configurable | `@google/genai` | Sí | Sí | Medio |
| Generales | LangGraph integrado | OpenAI / Gemini | Depende | Sí | Medio |

## 10. Auditoría módulos funcionales
- **Planificación:** 33 referencias (estructurada, con estado).
- **Test Prep:** 95 referencias, incluyendo blueprints y QA manual/automático.
- **Evaluaciones:** En base de datos listas para la conexión completa (gradebook/rubrics).

## 11. Auditoría interconexión entre módulos
| Origen | Destino | Existe conexión | Cómo funciona | Qué falta |
|---|---|---|---|---|
| Planificación mensual | Planificación semanal | Sí | En base de datos y flujos lógicos | Ajustes de paso final |
| Planificación semanal | Preparación pruebas | Parcial | Contexto | Integración en la UI final |

## 12. Auditoría Auth/Admin
| Elemento | Estado actual | Riesgo |
|---|---|---|
| Admin access | Presente | Bajo (No se verá afectado por créditos) |
| Usuario admin | Validado | Bajo |

## 13. Auditoría exportaciones/share links
| Área | Estado actual | Riesgo |
|---|---|---|
| DOCX/PDF | Operativo | Medio (mantener acceso con RPC) |
| Share links | Implementación robusta | Alto (Asegurar que el nuevo plan no restrinja lecturas públicas) |

## 14. Auditoría seguridad anti-secretos
- **`.env.local` / `.env`:** No trackeado ni expuesto.
- Ningún secreto encontrado en el arbol actual.
- Supabase remoto y Producción no fueron tocados.

## 15. Validaciones técnicas
| Comando | Resultado |
|---|---|
| `npm run lint` | OK (19 warnings, sin errores) |
| `npx tsc --noEmit` | Falla solo en directorio no versionado (`PROFEA_SAFE_EXPORT_FOR_CHATGPT`), src nativo OK |
| `npm run build` | Falla en el build del worker por el mismo directorio no versionado `PROFEA_SAFE_EXPORT_FOR_CHATGPT` |

## 16. Riesgos críticos encontrados
- Dependencia estructural de `runWithAiCredits` para todas las acciones de IA. Modificar este archivo requiere refactorización delicada para evitar caída del sistema.
- Las tablas y logs de `credit_wallets` manejan el estado actual de los usuarios. Al pasar a PROFEA+, el "wallet" deberá tratarse como *unlimited* lógicamente o ignorarse, manteniendo solo *rate limits*.

## 17. Bloqueadores antes de arquitectura PROFEA+
1. Desvincular UI de recargas/planes viejos de los Layouts.
2. Adaptar la pasarela de MP para procesar un solo `plan_id`.
3. Re-escribir la guardia de créditos (`runWithAiCredits` o `ai-credit-guard.ts`) para aceptar "PROFEA+" como pase libre.

## 18. Archivos críticos a tocar en prompts 16.x
| Archivo | Motivo |
|---|---|
| `src/lib/plans.ts` | Centraliza los planes actuales, debe apuntar al nuevo. |
| `src/lib/credits.ts` | Controla la deducción e inyección. |
| `src/components/ai-credits/*` | Componentes que deben ocultarse o eliminarse. |

## 19. Tablas críticas a tocar en prompts 16.x
| Tabla | Motivo |
|---|---|
| `subscriptions` | Actualizar el catálogo de estados y plan_id. |
| `credit_wallets` | Manejar la degradación de IA si corresponde. |

## 20. Recomendación de implementación 16.1–16.14
- Fase 1: Limpieza visual (Ocultar UI de recargas, planes antiguos y métricas de créditos a los usuarios).
- Fase 2: Ajuste de pasarela MercadoPago (Solo Plan PROFEA+).
- Fase 3: Ajuste de Guardia de IA (`runWithAiCredits`) a Rate Limits + Continuidad.
- Fase 4: Monitoreo interno real-time de costos por usuario.

## 21. Preguntas pendientes para Jorge
- ¿El downgrade a modelo barato será notificado al usuario o sucederá silenciosamente?
- ¿El límite diario se aplicará por módulo o general de la plataforma?

## 22. Recomendación final
Abordar los prompts 16.x separando estrictamente la UI de la lógica de Base de Datos. Primero esconder todo lo relacionado a créditos visuales, luego reescribir `ai-credit-guard` y MercadoPago en pasos independientes.
