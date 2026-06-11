# PROMPT 16.5 — PROFEA+ Billing UI

## 1. Objetivo
Preparar la interfaz gráfica de Billing (Suscripción) para presentar el nuevo plan único `PROFEA+` a USD 22/mes, eliminando cualquier visualización de los planes antiguos (Aula, Avanza, Potencia), créditos IA y recargas, todo esto sin afectar la lógica de backend de MercadoPago y respetando la compatibilidad de datos heredados.

## 2. Alcance
- UI de Billing (`/app/billing`).
- Componente presentacional exclusivo del nuevo plan (`ProfeaPlusPlanCard`).
- Definición formal del plan en el modelo base (`src/lib/plans.ts`).
- Validación en el entorno Preview para Desktop y Mobile.

## 3. UI implementada
- Se limpió el `page.tsx` de Billing eliminando la barra de progreso de consumo de límites (`Progress`) y el historial de acciones.
- Se implementó una tarjeta central estática mostrando claramente el acceso a las herramientas Profe A+ por un monto recurrente.
- Se eliminaron las referencias a los planes anteriores de la interfaz.

## 4. Plan PROFEA+
- Configurado como un plan nuevo (`profeaplus`) en `src/lib/plans.ts` con límite ampliado y créditos en 0.
- Precio referencial: USD 22/mes.
- Estado del botón en UI: `Activación próximamente`, en modo deshabilitado, impidiendo a los usuarios ejecutar la acción prematuramente.
- Beneficios listados: Planificación mensual/semanal, preparación de pruebas, evaluaciones, reportes automáticos, exportaciones, historial IA bajo uso justo.

## 5. Planes legacy
- Se mantuvieron en `src/lib/plans.ts` marcados con un comentario `Legacy`.
- Siguen listados en `PLANS` pero ya no son parte de `OFFICIAL_PLAN_IDS`.

## 6. MercadoPago
- **No se tocó**.
- Las rutas `src/app/api/payments/checkout/route.ts` y las actions respectivas continúan usando el flujo de MercadoPago intacto.
- **Pendiente para 16.6:**
  - crear plan recurrente PROFEA+;
  - mapear suscripciones legacy;
  - ocultar definitivamente lógica de recargas;
  - adaptar webhook;
  - QA MercadoPago STAGING.

## 7. Botones y estados
- El botón de compra fue reemplazado por un botón genérico `disabled` con el texto "Activación próximamente".
- Debajo, una advertencia asegura a los usuarios que su acceso a la plataforma continuará ininterrumpido durante la transición de medios de pago.

## 8. QA visual
- Verificado localmente y en Vercel Preview.
- La tarjeta se muestra centrada, no se ven recargas ni saldos anteriores.
- Adaptabilidad a pantallas Mobile 100% verificada mediante las clases de Tailwind (`max-w-sm mx-auto w-full`).

## 9. Qué NO se tocó
- Webhooks de MP.
- Lógica de Base de Datos / Supabase migrations.
- Generación con IA.

## 10. Validaciones
- `npm run lint` - Aprobado (warnings triviales de las variables no usadas restantes del backend viejo).
- `npx tsc --noEmit` - Aprobado (0 errores).
- `npm run build` - Aprobado (539ms en compilación).

## 11. Seguridad
- Secrets no impresos ni expuestos.
- Entorno de `Production` totalmente a salvo de modificaciones.

## 12. Riesgos pendientes
- Usuarios con sesiones activas que traten de renovar verán temporalmente un callejón sin salida (botón deshabilitado). Debe lanzarse el Checkout 16.6 a la mayor brevedad.

## 13. Próximo paso recomendado
Dado que la UI de cobro está lista y segura, el paso evidente es **Diseñar e Implementar el Backend de Cobro Único (16.6)** enlazando el botón deshabilitado con la API real de MercadoPago para la nueva Suscripción Recurrente PROFEA+.
