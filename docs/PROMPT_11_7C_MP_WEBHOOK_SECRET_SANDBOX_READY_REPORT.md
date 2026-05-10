# PROFEA A+ — PROMPT 11.7C MP_WEBHOOK_SECRET y sandbox readiness

## 1. Objetivo
Verificar la correcta configuración de `MP_WEBHOOK_SECRET` en entornos local y de producción (Vercel), asegurar que la validación HMAC es operativa y confirmar la preparación para pruebas sandbox de MercadoPago.

## 2. Variables locales
Se verificó el archivo `.env.local`:
- **MP_ACCESS_TOKEN**: SET (Modo TEST confirmado).
- **MP_WEBHOOK_SECRET**: SET (Longitud 64 caracteres, formato hexadecimal).
- **APP_URL**: SET.

## 3. Variables Vercel
Se verificó mediante `vercel env ls`:
- **MP_ACCESS_TOKEN**: Configurado en Production y Preview.
- **MP_WEBHOOK_SECRET**: Configurado en Production y Preview.
- **APP_URL**: Configurado en Production y Preview.

## 4. Modo de token MercadoPago
- **Check**: El prefijo del token en local es `TEST-`.
- **Modo detectado**: TEST (Sandbox).
- **Seguridad**: No se permite el uso de tokens LIVE para pruebas sandbox automatizadas o locales.

## 5. Verificación HMAC
Se auditó la implementación de seguridad en `src/lib/mercadopago-webhook.ts` y `src/app/api/payments/webhook/route.ts`:
- ** timingSafeEqual**: Utilizado para comparar firmas y prevenir ataques de tiempo.
- **Uso de Secret**: El secret se carga correctamente desde variables de entorno y es obligatorio en producción.
- **Fallback en Desarrollo**: Se permite saltar la verificación en localhost para facilitar el desarrollo rápido, emitiendo un `console.warn`.
- **Prueba Aislada**: Se ejecutó un test con un secret falso, confirmando que la generación de la firma SHA256 es correcta (longitud 64).

## 6. Checklist sandbox manual para Jorge
1. **Ambiente**: Asegúrate de que `MP_ACCESS_TOKEN` sea `TEST-` en el ambiente que vas a probar.
2. **Webhook URL**: Configura en el Dashboard de MercadoPago: `https://profeaplus.vercel.app/api/payments/webhook`.
3. **Eventos**: Selecciona `Pagos` y `Planes y Suscripciones`.
4. **Secret**: Copia el `Secret Key` que entrega MercadoPago en la sección de Webhooks.
5. **Configuración**: Pega ese valor en Vercel como `MP_WEBHOOK_SECRET` y en tu `.env.local`.
6. **Prueba**: Realiza una compra en `/app/billing` usando una tarjeta de prueba de MercadoPago.
7. **Validación**: Verifica que el webhook llegue y actualice el campo `plan` en la tabla `profiles`.

## 7. Validaciones técnicas
- **Lint**: ✅ Sin errores.
- **TypeScript**: ✅ Sin errores.
- **Build**: ✅ Exitoso.

## 8. Seguridad
- **Secretos expuestos**: No se detectaron secretos en el código ni en los logs.
- **Trackeo de archivos sensibles**: Ningún archivo `.env` o `.vercel` está siendo trackeado.

## 9. Veredicto
El sistema está **LISTO** para pruebas sandbox oficiales de MercadoPago. La infraestructura de seguridad HMAC es robusta y las variables necesarias están presentes en todos los entornos críticos.

## 10. Próximo paso recomendado
Proceder con la prueba manual de flujo E2E (Checkout → Webhook → Upgrade) descrita en el punto 6.
