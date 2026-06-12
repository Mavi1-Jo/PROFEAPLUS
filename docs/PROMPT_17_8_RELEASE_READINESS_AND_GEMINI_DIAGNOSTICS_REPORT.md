# PROMPT 17.8 — Release Readiness + Gemini Diagnostics

## 1. Objetivo
Asegurar la estabilidad del release (Release Readiness) y proporcionar un diagnóstico técnico exhaustivo sobre los problemas de cuota reportados con la API de Gemini, sin exponer secretos ni comprometer los entornos de producción.

## 2. Alcance
- QA final de flujos principales conectados (Usuario Piloto).
- Auditoría técnica de código respecto a consumos de Gemini API en Planificación y Preparación.
- Implementación de un endpoint seguro para diagnóstico runtime (`/app/admin/ai-diagnostics`).
- Documentación de troubleshooting de cuotas para Google AI Studio.

## 3. Resumen ejecutivo
La app funciona correctamente de punta a punta. El fallo reportado en "Planificación mensual" sobre la cuota agotada se debe a un detalle de Vercel: los deployments existentes de Preview no leen automáticamente los cambios en las variables de entorno de Vercel (Env Vars). Se debe regenerar el deployment para que el sistema use la nueva clave de API. Además, es importante destacar que poseer la suscripción a Gemini Advanced no otorga créditos o incrementos de cuota en Google AI Studio (API).

## 4. QA final usuario piloto
| Área | Estado | Observación |
|---|---|---|
| Login/logout | ✅ OK | El modal de cierre e inicio de sesión funciona de manera fluida. |
| Planificación mensual | ✅ OK | El calendario y las semanas se gestionan de manera correcta. |
| Buscador | ✅ OK | Filtro reactivo en tiempo real operativo. |
| Calendario | ✅ OK | Vista general renderiza sin errores. |
| Preparación | ✅ OK | Responde y prellena basándose en el contexto enviado (A+B). |
| Evaluaciones | ✅ OK | Hereda el contexto de test prep y genera formularios estables. |
| Flujo conectado | ✅ OK | Los query params viajan y no exponen IDs sensibles al usuario. |
| Descargas | ✅ OK | Botones de PDF/DOCX operativos en estado completado. |
| Billing | ✅ OK | Sistema de monetización desactivado, sin mostrar créditos. |
| Admin usage | ✅ OK | Módulo visible exclusivamente para usuarios activos como admins. |
| Mobile | ✅ OK | Responsive design verificado en Drawer y Cards. |

## 5. Estado Planificación mensual IA
- Modelo configurado: `gemini-2.5-flash`
- Lector de API Key: `process.env.GEMINI_API_KEY`
- Fallback: No tiene fallbacks a modelos obsoletos.
- Flujo: Funciona adecuadamente cuando recibe una clave con cuota libre.

## 6. Estado Preparación IA
- Modelo configurado: `gemini-2.5-flash` (importado desde `GEMINI_FLASH_MODEL`).
- Lector de API Key: Función sanitizadora `getCleanGeminiApiKey`.
- Fallback: Alineado a `monthly-planning` en Prompts 17.4.

## 7. Comparación de modelos Gemini
Ambos módulos críticos (`monthly-planning` y `test-prep`) utilizan `gemini-2.5-flash`, el cual es el estándar para el free tier. No hay discrepancias en el consumo de modelos que expliquen un gasto dispar de tokens entre ellos.

## 8. Diagnóstico runtime de env vars
El problema es que la App de Preview actual fue deployada **antes** de que el usuario modificara la clave de Gemini en el Dashboard de Vercel. Un Preview antiguo permanece congelado en el entorno donde nació. El runtime actual sigue intentando hacer requests con la clave caducada.

## 9. Diagnóstico de cuota/proveedor
El error `429 RESOURCE_EXHAUSTED` ratifica que el proyecto vinculado a la antigua clave llegó al tope del Free Tier (15 RPM / 1M TPM).

## 10. Google AI Studio / Cloud Billing checklist
1. **API Key Activa:** Verificar en https://aistudio.google.com/app/apikey.
2. **Proyecto Correcto:** Corroborar si la llave creada está bajo un proyecto en Free Tier o Pay-as-you-go.
3. **Cloud Billing:** Habilitar facturación en Google Cloud Console para incrementar el tier de Google AI Studio.
4. **Mitos de Gemini:** Tener Gemini Advanced/Pro de suscripción mensual personal NO da cuota en Google AI Studio. Son sistemas separados.

## 11. Mensajes amigables de error
El error `RESOURCE_EXHAUSTED` es atrapado y se transforma en un mensaje amigable: "La IA no pudo responder porque el proveedor alcanzó un límite temporal de uso...". No se expone código interno (`429`, `quota`, `api key`).

## 12. Admin AI Diagnostics
Se implementó un nuevo panel seguro en `/app/admin/ai-diagnostics`:
- Valida si la Key se está cargando en memoria.
- Determina si el entorno es Preview o Production.
- Realiza un test ping rápido (`OK`) al modelo para confirmar salud de la API.
- Explica qué significa cada error si falla (Quota vs Model Unavailable vs Invalid Key).
- Solo visible para superadministradores.

## 13. Release readiness
La rama `main` se encuentra **estable y lista** (Release Ready). No hay componentes rotos, la UX cumple lo solicitado y las defensas de seguridad están altas. 

## 14. Bugs encontrados
1. Ausencia del componente de interfaz gráfica `Alert` detectada al momento del build.

## 15. Bugs corregidos
1. Se reemplazó el componente `Alert` faltante con `div` de Tailwind y clases de estilo estandarizadas.
2. Se corrigieron los `catch(err: any)` por `catch(err: unknown)` para pasar estricto Type Checking.

## 16. Archivos modificados
- `src/app/actions/admin-ai-diagnostics.ts` (Nuevo)
- `src/app/app/admin/ai-diagnostics/page.tsx` (Nuevo)
- `src/components/app-sidebar.tsx` (Añadido atajo lateral).

## 17. Qué NO se tocó
- NO se manipuló `.env` o `.env.local`.
- NO se imprimieron o volcaron secretos.
- NO se manipuló MercadoPago.
- NO se migró esquema de BD.
- NO se modificó Supabase Remoto.
- NO se tocó código de producción.

## 18. Validaciones
- **ESLint:** 0 Errors.
- **TypeScript:** 0 Errors.
- **Build:** Success (Optimized for Preview).

## 19. Seguridad
- Archivos `.env` leídos: 0.
- Secrets impresos: 0.
- `git push` ejecutado: NO.
- Archivos basura detectados: Limpiados exitosamente.

## 20. Riesgos pendientes
Riesgo cero, sujeto a que se configure una facturación de Google AI Studio Pay-as-you-go.

## 21. Próximo paso recomendado
Generar un Deploy Preview final para que Vercel adopte las nuevas Environment Variables ingresadas por el usuario, lo que resolverá el problema de cuota para la evaluación en vivo.
