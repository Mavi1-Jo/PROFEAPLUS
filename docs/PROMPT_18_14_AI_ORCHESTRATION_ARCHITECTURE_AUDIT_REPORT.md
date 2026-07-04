# PROMPT 18.14 — AI Orchestration Architecture Audit

## 1. Objetivo
Auditar la arquitectura actual de invocación, control, facturación y seguridad de las peticiones IA en Profe A+. Diseñar el estado objetivo del **AI Orchestrator** y establecer un roadmap técnico seguro para su implementación paulatina desde la versión 18.15 en adelante.

## 2. Estado base del proyecto
El proyecto cuenta con varios módulos educativos que consumen IA. Recientemente, se ha integrado AI Safety (anonimización y guardarraíles) en: Reforzamiento, Mensajes, Reportes, Resumen Semanal y Planificación Mensual. Aún existen módulos legacy o pendientes como Documentos Institucionales y Evaluaciones. Se detecta una migración de un sistema de créditos legacy (`ai_credits`) hacia un modelo freemium/Profe A+ (`ai_usage_events`), con un Gateway (`ai_gateway_metrics`) incipiente introducido recientemente.

## 3. Resumen ejecutivo
La arquitectura actual de IA está fragmentada. Si bien el AI Safety ha logrado centralizar la protección de datos por módulo, la invocación de IA real (Gemini) se hace desde Server Actions dispersos, en ocasiones usando la SDK de `@google/genai` (vía `provider-gateway.ts`) y en otras usando `@langchain/google-genai` (ej. en `graph/grading/nodes.ts`). Hay un riesgo de mantenibilidad y control de costos alto, ya que las políticas de fallback, retries, medición de calidad y limits no están centralizadas, sino esparcidas en utilidades como `ai-credit-guard.ts` o `profea-usage.ts`. Se requiere urgentemente el **AI Orchestrator** para centralizar el flujo completo: `Invocación -> Permisos -> Safety In -> LLM -> Safety Out -> Costo/Quality -> Respuesta`.

## 4. Mapa de llamadas IA actuales

| Archivo | Módulo | Tipo de llamada | Riesgo | Recomendación |
|---|---|---|---|---|
| `src/lib/ai/provider-gateway.ts` | Base Gateway | SDK GoogleGenAI directa | Medio | Centralizar como un ProviderAdapter dentro del Orchestrator. |
| `src/lib/ai/graph/report/nodes.ts` | Reportes (Langchain) | ChatGoogleGenerativeAI | Alto | Reemplazar dependencia pesada de Langchain por SDK estándar bajo el Orchestrator. |
| `src/lib/ai/graph/grading/nodes.ts` | Evaluaciones (Langchain) | ChatGoogleGenerativeAI | Alto | Igual que Reportes, migrar a SDK estándar orquestada. |

## 5. Mapa de Server Actions IA
Existen múltiples Server Actions (`src/app/actions/*`) que encapsulan la lógica IA. Algunos ejemplos:
- `monthly-planning.ts`: Generación, análisis y ajustes de planificaciones.
- `weekly-summary.ts`: Generación de narrativas.
- `test-prep.ts`: Generación de pruebas.
- `reports.ts`: Invocación del grafo de langchain para reportes.
Actualmente, cada action asume la responsabilidad de llamar a la IA, chequear uso y manejar errores locales.

## 6. Mapa de wrappers de uso/cobro/legal
- `runWithProfeaUsage`: Encapsula control de cuotas para el plan Profe A+ en STAGING/Preview.
- `runWithAiCredits`: Wrapper legacy para el sistema anterior de créditos, puenteado temporalmente.
- `teacherReviewRequired`: Mandato de UI y Safety. Se envía al payload, pero el Action confía en que el front-end muestre el aviso.

## 7. Mapa de AI Safety actual

| Módulo | Estado | Observación |
|---|---|---|
| Reforzamiento | Protegido | Usa `data-safety-check`. |
| Mensajes | Protegido | Usa `message-safe-context`. |
| Reportes | Protegido | Usa `report-safe-context`. |
| Weekly Summary | Protegido | Usa `weekly-summary-safe-context`. |
| Planificación mensual | Protegido | Usa `monthly-planning-safe-context`. |
| Preparación de pruebas | Pendiente parcial | Requiere revisión. |
| Documentos institucionales | Pendiente | Vulnerable a inyección PII. |
| Evaluaciones / Dashboard | Pendiente | Vulnerable. |

## 8. Mapa de operaciones IA actuales y futuras

| Operation key | Módulo | Riesgo | Pipeline futuro sugerido | Tier free | Tier paid |
|---|---|---|---|---|---|
| `monthly_planning.analyze` | Planificación | Bajo | single_shot | Sí (lite) | Sí (flash) |
| `monthly_planning.generate` | Planificación | Medio | reviewed_generation | No (heavy) | Sí (flash) |
| `reports.generate` | Reportes | Alto | validated_generation | No | Sí |
| `messages.generate` | Mensajes | Alto | reviewed_generation | Sí (lite) | Sí |
| `evaluations.generate` | Evaluaciones | Muy Alto | validated_generation | No | Sí |

*(Nota: En la fase de implementación se crearán las registries exactas).*

## 9. Estado free vs paid actual

| Capa | Existe hoy | Limitación | Recomendación |
|---|---|---|---|
| free_trial | Sí (`free`) | Hardcoded a cuota básica. | Mapearlo a `tier-policy` formal. |
| paid | Sí (`profeaplus`) | Permite bypass de créditos legacy. | Desvincular de `ai_credits` legacy por completo. |
| admin | Sí (`admin`) | Override. | Formalizar en `ai_access`. |
| institutional | No | N/A | Crear tier escalable sin límite individual. |

## 10. Diseño objetivo del AI Orchestrator
El Orchestrator será una capa Singleton/Registry-based que encapsula:
- **AI Safety Layer:** Puntos de entrada/salida obligatorios de PII/Sensible.
- **Tier Policy Engine:** Rechaza peticiones si el usuario no tiene acceso.
- **Operation Policy Registry & Model Registry:** Define qué modelo ejecuta cada `operationKey`.
- **Pipeline Runner:** Define si la operación requiere multi-step (generar -> validar rúbrica -> refinar).
- **Quality & Telemetry:** Loguea asíncronamente en `ai_gateway_metrics`.
- **Admin AI Control Center:** UI para gestionar prompts, fallbacks, ver logs sin PII y analizar benchmark.

## 11. Contrato futuro `runAiOperation`
```ts
export async function runAiOperation<T>(input: {
  operationKey: string;
  userTier: string;
  safeContext: string | Record<string, any>;
  outputSchema?: z.ZodType<T>;
  requestedMode?: "ahorro" | "completo";
  teacherReviewRequired?: boolean;
}): Promise<{ data: T; metadata: AiTelemetry; qualityScore?: number }>
```

## 12. Estado migraciones/tablas IA existentes
Existen `ai_credits`, `ai_usage_events`, y la recién creada `ai_gateway_metrics` (19.4). La recomendación es usar **`ai_gateway_metrics`** como tabla core para observabilidad, y **`ai_usage_events`** para facturación. Se deben dropear eventualmente las funciones de `ai_credits` (Legacy).

## 13. Roadmap recomendado 18.15–18.30
- 18.15 — AI Operation Contract + estructura base del Orchestrator.
- 18.16 — Provider Registry + Model Registry + Alias Resolver.
- 18.17 — Tier Policy Engine free/paid/admin/institutional.
- 18.18 — Quality Measurement Engine + rúbricas por operación.
- 18.19 — Pipeline Runner single/reviewed/validated/adaptive.
- 18.20 — Cost Estimator + Telemetría segura.
- 18.21 — Benchmark interno + evaluación mensual de modelos.
- 18.22 — Admin AI Control Center básico.
- 18.23 — Integración piloto del Orchestrator en operación de bajo riesgo.
- 18.24 — Integración en Planificación mensual.
- 18.25 — Integración en Mensajes y Reportes.
- 18.26 — Integración en Reforzamiento y Weekly Summary.
- 18.27 — AI Safety en Documentos institucionales.
- 18.28 — AI Safety en Evaluaciones/Dashboard.
- 18.29 — Hardening final: Bloquear llamadas directas SDK en todo Server Action.
- 18.30 — Release candidate del Orchestrator.

## 14. Qué NO implementar todavía
No se ha implementado código funcional. No existen carpetas `/ai-orchestration/` ni se han migrado Server Actions reales. Todo se mantiene en fase de diseño.

## 15. Validaciones

| Comando | Resultado |
|---|---|
| student-alias.test.ts | OK |
| ai-safe-payload.test.ts | OK |
| data-safety-check.test.ts | OK |
| message-safe-context.test.ts | OK |
| report-safe-context.test.ts | OK |
| weekly-summary-safe-context.test.ts | OK |
| monthly-planning-safe-context.test.ts | OK |
| npm run lint | 0 errores |
| npx tsc --noEmit | OK |
| npm run build | OK |

## 16. Seguridad
- .env.local leído: NO
- .env leído: NO
- Secrets impresos: NO
- Supabase remoto tocado: NO
- Migraciones ejecutadas: NO
- MercadoPago tocado: NO
- Production tocada: NO
- Push realizado: NO

## 17. Deploy Preview
- URL: `https://profeaplus-6ys23ed9z-mavi-innovaitions-projects.vercel.app`
- Target: null
- Production tocada: NO

## 18. Commit
- Hash: (Commit previo: `f845e0a`, Commit audit: `docs`)
- Mensaje: `docs: audit AI orchestration architecture`
- Push: NO

## 19. Resultado
PROMPT 18.14 aprobado: SÍ

## 20. Observaciones
- Riesgos críticos: La dependencia de `@langchain` en los módulos de evaluación y reportes complica la estandarización del Orchestrator.
- Decisiones pendientes: Determinar si el `TierPolicyEngine` consultará base de datos en tiempo real o dependerá de JWT local.
- Próximo paso recomendado: Avanzar a **18.15 — AI Operation Contract + estructura base del Orchestrator**.
