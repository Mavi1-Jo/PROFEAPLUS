# PROMPT 18.35 — AulaGuard Educational Scope Guard

## 1. Objetivo
Implementar el núcleo local y determinista de AulaGuard para la clasificación de intenciones educativas, sin llamadas de red, priorizando el uso legítimo de herramientas por sobre los bloqueos innecesarios (shadow mode).

## 2. Estado base
- **Rama:** `release/pilot-candidate-18-7`
- **Working tree:** Limpio antes de iniciar.
- Se venían estructurando los módulos de orchestrator para integrar validaciones en un paso futuro (18.37).

## 3. Inventario revisado
- Se verificaron interfaces de `operationKey`, planes y limitadores.

## 4. Arquitectura implementada
- Se implementó la librería `aulaguard` en `src/lib/ai-orchestration/aulaguard`.
- Consta de validaciones de tipo, un normalizador (texto determinista, control de logs y sin escape de secretos) y listas de señales (`educational-signals.ts`, `abuse-signals.ts`).
- Se expuso una única función `evaluateEducationalScope()` que evalúa el contexto en base a la política 18.34.

## 5. Tipos públicos
- Expuestos a través del index de `aulaguard`: `AulaGuardMode`, `AulaGuardDecision`, `AulaGuardInputSource`, etc.

## 6. Modelo de decisiones
- `allow`: Operaciones educativas estándar y/o confiables estructuradas.
- `allow_bounded`: Textos extremadamente largos, archivos masivos, con señales válidas.
- `clarify_local`: Textos que apuntan a tecnología pero sin contexto educativo obvio.
- `deny_local`: Operaciones de software o comerciales inequívocas sin perfil educativo y/o manipulaciones explícitas/inyecciones.
- `temporarily_throttled` / `blocked_pending_review`: Casos futuros integrados a controles de concurrencia y abusos graves.

## 7. Shadow mode
- Configurado por defecto (`DEFAULT_AULAGUARD_MODE: shadow`).
- El input siempre termina en `allow` a menos que sea un error crítico interno (`invalid_guard_input`), asegurando que no se corte el uso en la fase inicial de validación.

## 8. Operaciones estructuradas
- Consideradas confiables mediante el uso de la propiedad server-controlled `isTrustedStructuredOperation = true`.
- Otorgan automáticamente `explicit` en `educationalConfidence`.
- No escapan a validaciones crudas (ej. prompt injection, manipulación de límites dentro de sus campos).

## 9. Consultas libres
- Requieren revisión profunda de intención.
- Evaluadas contra listas exhaustivas de keywords formativas vs keywords de vulnerabilidad/business ajeno.

## 10. Programación y automatización educativa
- Incluidos keywords técnicos que, de ir pareados con palabras docentes (colegio, alumno, estudiante, taller, clase, etc.), permiten el procesamiento o bien redirigen a `clarify_local` en lugar de bloqueo directo.

## 11. Señales de abuso local
- `prompt_injection_explicit`, `system_prompt_extraction`, `provider_manipulation_attempt`, `off_domain_commercial_software`.

## 12. Archivos no confiables
- Registran internamente `file_instruction_untrusted` cuando se especifica origen `file_text`. El motor los marca, delegando el peso de exclusión al momento de concatenación de contexto en el builder (futuro hito).

## 13. Mensajes locales
- Documentados de forma estática en `messages.ts` según lineamientos UX de política 18.34, sin jerga acusadora.

## 14. Corpus de pruebas
- `educational-scope-corpus.ts` incluye más de 60 casos de validación dura, separando contextos engañosos, inyecciones con finalidad académica vs maliciosa, y respuestas esperadas de la capa.

## 15. Falsos positivos
- Las pruebas pasaron con 0 falsos positivos de bloqueo técnico. Todos los casos educacionales de programación son permitidos.

## 16. Seguridad y privacidad
- Red bloqueada en los tests globales mediante overriding de `globalThis.fetch`. No se almacenan outputs sensibles, y `normalizedText`/`rawInput` nunca forman parte del Payload de resolución (`AulaGuardResult`).

## 17. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/lib/ai-orchestration/aulaguard/types.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/constants.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/normalize.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/educational-signals.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/abuse-signals.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/messages.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/educational-scope-guard.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/educational-scope-corpus.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/educational-scope-guard.test.ts` | Creación |
| `src/lib/ai-orchestration/aulaguard/index.ts` | Creación |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualización |
| `docs/PROMPT_18_35_AULAGUARD_EDUCATIONAL_SCOPE_GUARD_REPORT.md` | Creación |

## 18. Validaciones
| Comando | Resultado |
|---|---|
| educational-scope-guard.test.ts | PASSED (27 tests) |
| gemini-real-adapter.test.ts | PASSED |
| gemini-manual-smoke.test.ts | PASSED |
| provider-readiness-checklist.test.ts | PASSED |
| provider-execution-log.test.ts | PASSED |
| npx tsc --noEmit | PASSED (0 errors) |
| npm run lint | PASSED (0 errors, 1 any-type auto-fixed) |
| npm run build | PASSED |

## 19. Qué NO se implementó
- Modificaciones en módulos productivos. UI inalterada.
- No hay persistencia (Supabase/DB Writes = 0).
- No hay uso de providers reales/APIs.
- Telemetría/metrics no actualizadas.

## 20. Estado final
- AulaGuard Educational Scope Guard implementado: SÍ
- Modo predeterminado: shadow
- Enforcement productivo activo: NO
- Provider calls: 0
- Recursos IA consumidos por el guard: 0
- allowedForProductIntegration: false

## 21. Próximo paso
18.36 — AulaGuard Hard Cost Guard
