# PROMPT 16.6 — MercadoPago PROFEA+ STAGING

## 1. Objetivo
Preparar la integración de MercadoPago para el plan único PROFEA+ (Suscripción Mensual) en modo seguro STAGING. Se debe asegurar que no se ejecuten pagos reales ni se afecte a usuarios de producción o legacy, y no exponer secretos al frontend.

## 2. Documentación oficial revisada
- **Suscripciones**: `https://www.mercadopago.cl/developers/es/reference/subscriptions/_preapproval/post` (creación de suscripción sin plan asociado).
- **Planes**: `https://www.mercadopago.cl/developers/es/reference/subscriptions/_preapproval_plan/post` (creación de plan base).
- **Webhooks**: `https://www.mercadopago.cl/developers/es/docs/your-integrations/notifications/webhooks`
- **URLs retorno**: Concepto de `back_url` vs `init_point`.

## 3. Estado MercadoPago actual
| Elemento | Estado |
|---|---|
| Checkout productivo | `src/app/api/payments/checkout/route.ts` intacto, usando `PreApproval` sin plan. |
| Webhooks productivos | `src/app/api/payments/webhook/route.ts` intacto, escucha eventos de `payment` para recargas de créditos IA. |
| Plan legacy | Compatibilidad garantizada en `src/lib/plans.ts`. |
| PROFEA+ staging | Preparado y encapsulado en una nueva ruta de checkout para pruebas. |

## 4. Decisión técnica
Se implementará preliminarmente la suscripción sin plan asociado (Opción B) usando `PreApproval`, ya que es idéntica al flujo legacy de la plataforma (`src/app/api/payments/checkout`), reduciendo dependencias complejas con el sandbox de MercadoPago. Esto facilita el STAGING. En la fase productiva se puede migrar a Opción A (`preapproval_plan`) si se desea centralizar el precio desde el dashboard de MercadoPago.

## 5. Configuración segura
Creado `src/lib/mercadopago/config.ts`:
- Helpers `isMercadoPagoStagingEnabled()`, `getMercadoPagoEnvironment()`, `assertMercadoPagoNotProduction()`.
- Validaciones en backend que impiden interactuar si no hay tokens o si el entorno de ejecución está en `production`.

## 6. Endpoint/Server Action STAGING
Ruta creada en `src/app/api/billing/profea-plus/checkout/route.ts`:
- Revisa auth (`user` de Supabase).
- Llama a `assertMercadoPagoNotProduction()` que aborta la llamada si detecta producción.
- No graba en base de datos productiva (Supabase remoto).
- Devuelve la URL de `init_point`.

## 7. Botón Billing
El componente `ProfeaPlusPlanCard` ha sido modificado y ahora depende de la bandera de entorno `NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT`:
- Si es `false` o no existe (producción), el botón se mantiene desactivado con "Activación próximamente".
- Si es `true` (solo Preview/Staging), el botón pasa a decir "Probar suscripción en STAGING" y ejecuta la ruta POST de checkout temporal.

## 8. Webhooks
En el futuro (16.7), el webhook deberá modificarse para:
| Evento MercadoPago | Acción futura en PROFEA+ |
|---|---|
| `subscription/preapproval created` | Crear o actualizar suscripción local en DB. |
| `authorized/active` | Activar acceso en `user_entitlements` a `profea_plus`. |
| `paused/cancelled` | Bajar acceso a `free` al fin del periodo. |

Los webhooks actuales que detectan pagos únicos (`payment` de recargas IA) se mantendrán intactos mientras duren las sesiones legacy.

## 9. Supabase futuro
No se ejecutaron migraciones. Cuando se despliegue a STAGING la etapa 16.7, deberán crearse/modificarse las siguientes columnas en una tabla tipo `subscriptions` o `user_entitlements`:
- `mp_preapproval_id`
- `subscription_status` (`active`, `paused`, `cancelled`)
- `current_period_end`

## 10. QA seguro
- Billing carga correctamente.
- La tarjeta de suscripción muestra que está desactivado por defecto sin la variable NEXT_PUBLIC activada.
- El servidor requiere la lectura del token de servidor (`MP_ACCESS_TOKEN`) bloqueando la solicitud si no está configurado de manera segura.
- Legacy no fue tocado.

## 11. Qué NO se tocó
- MercadoPago Productivo (tokens o webhooks de PROFEA antiguo).
- Supabase Productivo.
- Sistema de RLS, créditos, y límites IA de Supabase.
- Rutas públicas y flujos de login.

## 12. Validaciones
Se verificará con:
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`

## 13. Seguridad
- `.env.local` no fue leído ni expuesto en los logs.
- Secrets no impresos (Tokens `MP_ACCESS_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY` o `GEMINI_API_KEY`).
- No se han subido cambios a repositorios remotos que afecten directamente al funcionamiento sin revisión manual previa.
- Todas las rutas y acciones están blindadas en el servidor.

## 14. Riesgos pendientes
El cobro y registro mediante un sandbox se debe ejecutar para confirmar compatibilidades con el webhook. Un error en STAGING no afecta producción, pero un problema con el payload del webhook de Suscripciones puede requerir un par de ciclos de prueba en sandbox antes del lanzamiento real.

## 15. Próximo paso recomendado
Actualizar las variables de entorno de Vercel Preview para el entorno STAGING, habilitando el `NEXT_PUBLIC_ENABLE_MP_STAGING_CHECKOUT` a `true` y el Sandbox Token en `MP_ACCESS_TOKEN`. Luego, usar tarjetas de prueba (APRO) para verificar el viaje completo y analizar el payload del webhook real del sandbox.
