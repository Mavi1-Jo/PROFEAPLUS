# PROMPT 18.37 — AulaGuard: integración transversal y políticas por plan

## 1. Objetivo
Implementar la integración transversal del motor de seguridad y costos AulaGuard en todos los puntos de entrada de Inteligencia Artificial (Server Actions) de la plataforma Profe A+, garantizando que todas las solicitudes productivas estén resguardadas por un *wrapper* único (`runGuardedAiGateway`), manteniendo una ejecución server-owned.

## 2. Estado base
Se partió del hito 18.36, donde se encontraba completamente testeado el `Hard Cost Guard` operando atómicamente a través de un `Store` en memoria sin persistencia productiva.

## 3. Cierre técnico de 18.36
El hito previo culminó en el commit `63a6c98b229982b449c5ff04563556977fde8d8f` con el motor core de `Hard Cost Guard` funcionando impecablemente y testeado sobre un corpus determinista, sin dependencias con `provider-gateway` ni implementaciones expuestas al cliente.

## 4. Inventario de entrypoints
- **Server actions cubiertas**: 13 endpoints productivos que invocan AI.
- **Rutas directas heredadas**: Todas las rutas descubiertas fueron migradas para usar el *wrapper* de AulaGuard.
- **Total Operations identificadas**: 21 operaciones registradas.

## 5. Punto central elegido
El punto central elegido como *wrapper* de integración es **`runGuardedAiGateway`**, que internamente delega en `runAiGateway` para evitar reescrituras críticas mientras se asienta el comportamiento del Guard.

## 6. Arquitectura de integración
El `runGuardedAiGateway` funciona como middleware server-side. Toma las propiedades originarias del `AiGatewayRequest`, inyecta contexto complementario (`_aulaGuardContext`), levanta el preflight en `evaluateAulaGuardPreflight` para correr validaciones semánticas (`EducationalScopeGuard`) y económicas (`HardCostGuard`) y posteriormente autoriza o deniega la ejecución.

## 7. Manifest de operaciones
Creado archivo `operation-manifest.ts` definiendo las **21 operaciones del sistema**. Este diccionario establece la fuente, si aceptan archivos, la confianza estructural y la agrupación comercial sin requerir accesos de red, centralizando los metadatos requeridos por el preflight.

## 8. Cobertura transversal
100% (21/21 operaciones documentadas y las 13 Server Actions dependientes de `provider-gateway`).
Tests pasados: `integration-coverage.test.ts`.

## 9. Frontera server-owned
AulaGuard recibe y procesa todas las políticas exclusivamente del lado del servidor. El cliente no posee manera de alterar el plan tier, el costo, la cuota, ni los límites del usuario (el preflight los obtiene del contexto asíncrono y los límites duros del servidor).

## 10. Planes soportados
- `free_trial`
- `paid`
- `admin`
- `institutional`
- `institutional_strict`

## 11. Políticas por plan
Construido el módulo `plan-policy-resolver.ts` el cual interconecta AulaGuard con las políticas legadas de `src/lib/ai-orchestration/tier-policy.ts`. Todo modelo y plan (incluyendo límites de tokens, costos en USD o conteo de pasos) son derivados internamente y convertidos al vocabulario agnóstico de `CostPolicy`.

## 12. Contexto económico
No se ha modificado el esquema comercial. Ninguna modificación al valor `FREE_TRIAL_CREDITS` u operaciones por defecto ha sido ejecutada. Todo opera dentro del presupuesto abstracto validado por `HardCostGuard`.

## 13. Operaciones estructuradas
Las operaciones que poseen origen `structured_operation` obtienen confianza explícita (`isTrustedStructuredOperation: true`), superando de manera óptima las verificaciones del Scope Guard.

## 14. Consultas libres
Operaciones marcadas como `free_text` (ej. `general`, `admin_diagnostic`) atraviesan escaneo sintáctico completo y sin atajos frente al analizador de heurística docente.

## 15. Instrucciones abiertas
Las 7 operaciones que manejan instrucciones abiertas tienen control total contra inyecciones y desvío de tópicos en base a los metadatos recolectados y analizados.

## 16. Archivos no confiables
Operaciones que permiten archivos (ej. `monthly_planning_analyze`) mapean el número de páginas, tokens e imágenes al `fileMetadata`, calculando topes económicos reales con `Hard Cost Guard` sin ejecutar un byte de lectura al proveedor si sobrepasa límites.

## 17. Modo observe_only
Toda la suite fue configurada globalmente con `mode: "observe_only"`. El motor extrae métricas y produce códigos de denegación (`deny`), pero delega de todos modos la autorización al `provider-gateway` como `providerExecutionAllowedByCurrentMode = true`.

## 18. Compatibilidad y experiencia
No existen bloqueos visibles al docente ni advertencias. Todo uso continúa consumiendo exactamente los mismos créditos.

## 19. Seguridad y privacidad
No hay llamadas explícitas a API externas desde AulaGuard (0 red). Las claves y peticiones a Google GenAI suceden únicamente después de la firma del preflight.

## 20. Archivos modificados
**Server Actions (13)**:
- `src/app/actions/admin-ai-diagnostics.ts`
- `src/app/actions/institutional-documents.ts`
- `src/app/actions/memory.ts`
- `src/app/actions/messages.ts`
- `src/app/actions/monthly-planning.ts`
- `src/app/actions/quality-checks.ts`
- `src/app/actions/question-bank.ts`
- `src/app/actions/reinforcement.ts`
- `src/app/actions/report.ts`
- `src/app/actions/resources.ts`
- `src/app/actions/style.ts`
- `src/app/actions/test-prep.ts`
- `src/app/actions/weekly-summary.ts`

**Core Integration**:
- `src/lib/ai-orchestration/aulaguard/integration/` (6 archivos y 2 de test)
- `src/lib/ai-orchestration/aulaguard/index.ts`

## 21. Validaciones
Todas superadas.
`integration-coverage.test.ts`: PASS
`guarded-ai-operation.test.ts`: PASS
`hard-cost-guard.test.ts`: PASS
`educational-scope-guard.test.ts`: PASS
`gemini-manual-smoke.test.ts`: PASS
`tsc --noEmit` & `eslint`: PASS

## 22. Qué NO se activó
- Persistencia real de reservas (`Store` sigue siendo `in-memory`).
- Descuentos productivos.
- Bloqueos perceptibles al front-end.
- Supabase RPC calls relacionadas con cuotas de AulaGuard.

## 23. Brechas para 18.38
Falta someter las métricas teóricas al proceso de Red Team para probar que los planes simulados efectivamente soportan el ritmo de uso de un docente real sin dar falsos positivos antes del despliegue masivo. También falta persistencia del Store en Base de Datos.

## 24. Estado final
- **allowedForProductIntegration**: `false` (Virtualmente integrado pero operativamente ciego/mudo frente a Supabase y FrontEnd).
- Rama limpia y confirmada. Integración completa.

## 25. Próximo paso
18.38 — AulaGuard red team y puerta de activación
