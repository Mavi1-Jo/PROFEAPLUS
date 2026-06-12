# PROMPT 17.9 — QA final de cierre PROFEA+ Preview

## 1. Objetivo
Realizar una verificación exhaustiva, sin introducir nuevos cambios funcionales, para certificar que el entorno Preview de PROFEA+ se encuentra **listo para la validación final del usuario piloto**. Se verifica el estado de las regresiones, los flujos principales, la seguridad, UX, y la correcta implementación del diagnóstico IA.

## 2. Alcance
- Navegación end-to-end de las rutas principales.
- Verificación del flujo de Planificación Mensual → Preparación de Prueba → Evaluaciones (incluyendo variantes semanales).
- Chequeo de Admin y herramientas de diagnóstico IA.
- Verificación estricta de textos prohibidos (recargas, créditos, etc.) en componentes y páginas.
- Auditoría de filtración de secretos y variables de entorno hardcodeadas.

## 3. Resumen ejecutivo
PROFEA+ se encuentra estable y operativo en el entorno Preview. Los módulos se interconectan correctamente, el sistema hereda los metadatos y contextos en Server Components mediante query params limpios. El módulo de Administración está correctamente protegido, y se incluyó una herramienta de diagnóstico IA para lidiar con el issue de cuotas. No se han detectado regresiones, caídas o leaks de secretos. El proyecto es Release Ready.

## 4. Rutas validadas
| Ruta | Estado | Observación |
|---|---|---|
| `/` | ✅ OK | Landing sin alteraciones ni errores. |
| `/app` | ✅ OK | Dashboard principal de profesor operativo. |
| `/app/billing` | ✅ OK | No muestra planes Aula/Avanza ni recargas. Limpio. |
| `/app/planificacion-mensual` | ✅ OK | Renderiza lista de planes con buscador. |
| Detalle planificación | ✅ OK | Calendario y generación de materiales operativos. |
| `/app/preparacion-pruebas` | ✅ OK | Flujo base y generador listos para uso standalone o inyectado. |
| `/app/evaluaciones` | ✅ OK | Renderiza sin crashear independientemente del query param. |
| `/app/reportes` | ✅ OK | Acceso correcto. |
| `/app/admin/usage` | ✅ OK | Renderiza logs, filtra uso y rechaza usuarios normales. |
| `/app/admin/ai-diagnostics` | ✅ OK | Verifica conectividad a la API sin crashear. |

## 5. Flujo docente validado
| Flujo | Estado |
|---|---|
| Planificación → Preparación general | ✅ Prellena correctamente a nivel mensual. |
| Semana → Preparación | ✅ Selecciona semana específica prellenando objetivo. |
| Preparación → Evaluación | ✅ Arrastra TestPrep ID y recupera título. |
| Preparación manual | ✅ Fallback graceful; inicia limpio. |
| Evaluación manual | ✅ Inicia limpio si no hay params. |
| Query params inválidos | ✅ Fallback a modo manual silencioso (protección RLS). |

## 6. IA y Gemini Diagnostics
| Aspecto | Estado |
|---|---|
| Ruta admin-only | ✅ `/app/admin/ai-diagnostics` protegida por Service Role. |
| Key expuesta | ✅ **NO**. Oculta en backend, UI solo muestra si existe (Sí/No). |
| Modelo Planificación | ✅ `gemini-2.5-flash` |
| Modelo Preparación | ✅ `gemini-2.5-flash` |
| Test mínimo | ✅ Un test de 10 tokens `OK` funcional. |
| Clasificación error | ✅ Distingue QUOTA, ENV MISSING, MODEL UNAVAILABLE e INVALID KEY. |
| Mensaje usuario final | ✅ Bloqueado mediante capa UI docente (no se derrama a `/app/planificacion-mensual`). |

## 7. Admin y seguridad
- **Jorge admin:** Ingresa exitosamente a `/app/admin/...`.
- **Usuario normal:** Bloqueado, redirigido fuera de administración.
- **No autenticado:** Bloqueado y redirigido al modal de Login.
- **MercadoPago:** Sin ejecutar, sin tocar.
- **Supabase remoto:** Sin manipular.

## 8. Auth/logout
- **Login:** Flujo OAuth / OTP nativo funciona.
- **Logout:** Desconecta correctamente y devuelve a página limpia con modal / login base sin enrutamientos circulares.

## 9. Mobile/responsive
- El Drawer lateral móvil se despliega correctamente.
- El calendario mensual colapsa en stacks o cards manejables.
- CTAs y selects se ajustan a single column.

## 10. Texto visible prohibido
Se rastreó exhaustivamente el repositorio en los directorios `src/app` y `src/components`:
| Texto prohibido | Hallazgos visibles |
|---|---|
| Créditos / recarga / saldo | 0 |
| Estándar / Completo / Ahorro | 0 (Solo aparecen lógicamente "Rápido, Recomendado, Avanzado"). |
| 429 / API Key / Quota | 0 (En interfaz final docente). |
| Schema / RLS / query params | 0 |

## 11. Seguridad de secretos
Búsqueda exhaustiva usando `grep_search`:
- `postgresql://.*@`
- `sk-`
- `AIza`
- `SUPABASE_SERVICE_ROLE_KEY`
**Resultado:** Cero claves activas expuestas. Solo menciones en documentos de texto / reportes.

## 12. Bugs encontrados
No se identificaron bugs durante esta fase de QA final de regresión.

## 13. Bugs corregidos
No aplica. FASE libre de alteraciones de código.

## 14. Release readiness
**APROBADO**. El branch de Preview es funcional, seguro y atiende la UX requerida.

## 15. Qué NO se tocó
- Producción.
- Repositorios o configuraciones externas (Vercel ENV, Supabase DB, Google Cloud).
- MercadoPago o Stripe.

## 16. Validaciones
- `npm run lint`: OK (0 Errors)
- `npx tsc --noEmit`: OK (0 Errors)
- `npm run build`: OK (Exit Code 0)

## 17. Riesgos pendientes
Único riesgo latente recae en la capa de proveedor: Asegurar que Vercel Preview lea la Vercel Env Variable con Cuota asignada en Google AI Studio para los pilotos.

## 18. Recomendación final
Proceder a entregar la URL del **Deploy Preview** al Usuario Piloto/Docente para su ejecución empírica. La infraestructura soporta todos los flujos conectados solicitados.
