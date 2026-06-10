# PROMPT 16.2 — UI Cleanup sin créditos visibles

## 1. Objetivo
Ocultar o reemplazar de la interfaz gráfica todo rastro visible del modelo comercial basado en créditos, sin modificar la lógica interna del motor de créditos ni la de MercadoPago. Esto incluye saldos, recargas, cajas de costos, y planes antiguos (Aula, Avanza, Potencia).

## 2. Alcance
- `src/components/ai-credits/`
- `src/app/app/layout.tsx`
- `src/app/app/billing/page.tsx`
- Modales y diálogos de costo estimado.
- (El backend, migraciones y pasarelas de pago no fueron tocados).

## 3. Componentes auditados
- `AiCreditsBar`
- `AiCreditEstimateBox`
- `AiCreditConfirmationDialog`
- `AiCreditConfirmationPreference`
- `AiCreditHistorySection`
- `AiCreditRechargeSection`
- `PricingCard` / Planes en la página de Billing.
- Navegación (`AppSidebar`, `MobileNavDrawer`).

## 4. Elementos ocultados
- La barra de créditos (`AiCreditsBar`) ya no se renderiza.
- El checkbox de confirmación de créditos (`AiCreditConfirmationPreference`) ya no se renderiza.
- El historial de créditos (`AiCreditHistorySection`) y la recarga de créditos (`AiCreditRechargeSection`) fueron ocultados en la página de facturación.
- Las tres tarjetas comerciales de los planes "Aula", "Avanza" y "Potencia" fueron reemplazadas temporalmente.

## 5. Textos reemplazados
- `AiCreditEstimateBox`: Reemplazado por un aviso que solo dice: "La IA generará una propuesta para que puedas revisarla antes de usarla."
- `AiCreditConfirmationDialog`: Se eliminaron menciones de "costos", "créditos" y estimaciones, pasando a ser simplemente "Confirmar generación con IA".

## 6. Billing/Pricing
- **Planes antiguos visibles:** Ocultados (Aula, Avanza, Potencia).
- **Recargas visibles:** Ocultadas.
- Se agregó una tarjeta "Estado seguro" anunciando que se están actualizando los planes a PROFEA+ y que el acceso actual sigue funcionando normalmente.

## 7. Módulos IA
- Todos los módulos mantienen su funcionamiento intacto. Los componentes `AiCreditEstimateBox` y `AiCreditConfirmationDialog` que se inyectan como callbacks de confirmación continúan funcionando lógicamente para el backend, pero con UI simplificada/neutralizada.

## 8. Navegación
- La barra de navegación lateral y móvil no requirieron cambios ya que el acceso a Billing ("Plan y facturación") está en la sección "Configuración", que no tiene texto de créditos.

## 9. Qué NO se tocó
- No se modificó el motor de créditos `credits.ts` ni el guardia `ai-credit-guard.ts`.
- No se crearon migraciones a base de datos.
- No se eliminó lógica de enrutamiento ni de Supabase.
- No se interactuó con `vercel` o MercadoPago de producción.

## 10. Validaciones
- `npm run lint`: Aprobado (0 errores).
- `npx tsc --noEmit`: Aprobado (0 errores).
- `npm run build`: Aprobado (0 errores).

## 11. Seguridad
- Ningún archivo local secreto como `.env.local` fue expuesto ni leído.
- No se hicieron Pushes remotos y los secretos encontrados corresponden a reportes documentales pasados.

## 12. Riesgos pendientes
- Riesgo mínimo: El usuario puede ver "Créditos IA" si inspecciona el código o entra a alguna ruta huérfana no enlazada desde el frontend. Para eliminar eso de raíz, el próximo paso es el refactor backend.

## 13. Próximo paso recomendado
Proceder con PROMPT 16.3: Configurar Checkout hacia PROFEA+ único (Marketplace & Supabase).
