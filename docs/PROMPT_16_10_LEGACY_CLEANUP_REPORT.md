# PROMPT 16.10 — Limpieza técnica controlada legacy

## 1. Objetivo
Hacer una limpieza técnica segura de residuos de la arquitectura anterior (legacy `ai-credits` y flujos de recargas), eliminando warnings inútiles, variables no utilizadas e imports obsoletos, sin comprometer ninguna función del core, MercadoPago, Supabase o el flujo de Producción de PROFEA+.

## 2. Alcance
- Reducción de warnings (importaciones sin uso, props inactivas).
- Limpieza interna de los componentes `ai-credits-*` que fueron ocultados en STAGING/PROD.
- Revisión de texto visible confirmando que PROFEA+ se presenta 100% como un plan sin recargas ni créditos.
- Operación restringida (sin tocar lógica transaccional de créditos ni rate limiter).

## 3. Warnings iniciales
- **33 warnings** identificados al correr `npm run lint`. La mayoría eran `unused-vars` de librerías de íconos o props en componentes deshabilitados (como `ai-credits-bar`).

## 4. Limpieza aplicada
Se modificaron los siguientes archivos para remover variables o imports innecesarios:
- `src/components/ai-credits/ai-credits-bar.tsx`
- `src/components/ai-credits/ai-credit-confirmation-preference.tsx`
- `src/components/ai-credits/ai-credit-confirmation-dialog.tsx`
- `src/components/ai-credits/ai-credit-estimate-box.tsx`
- `src/app/app/billing/page.tsx`
- `src/app/actions/style.ts`
- `src/app/api/billing/profea-plus/checkout/route.ts`
- `src/app/api/exports/report/[id]/route.ts`

## 5. Componentes legacy revisados
Los componentes bajo `src/components/ai-credits/*` se mantienen en la base de código porque aún exportan funciones/tipos que el compilador exige, o porque sirven como placeholders que retornan `null`. Se vaciaron internamente para no arrastrar dependencias visuales no utilizadas (`Coins`, `Lucide`, etc.). Las tablas y la lógica `runWithAiCredits` permanecen intactas por compatibilidad cruzada hasta su deprecación definitiva.

## 6. Textos visibles revisados
- Se ejecutó un escaneo recursivo buscando `crédito|créditos|saldo|recarga|Aula|Avanza`.
- Todos los resultados UI apuntaban a "Sin tarjeta de crédito" (landing pages de demostración) y a "Sin créditos ni recargas" (en la página del plan premium).
- Los resultados internos (backend) correspondían a errores controlados o excepciones legadas que son atrapadas por el normalizador (`getFriendlyAiErrorMessage`), por lo cual **no son visibles para el usuario**.
- Estado: Aprobado visualmente.

## 7. QA mínimo
- `app/billing`: Carga normal, sin créditos.
- `app/preparacion-pruebas`: Navegación óptima, UI limpia.
- `app/planificacion-mensual`: Formulario de modos de IA y generación funcionan.
- **Resultado:** No hay crashing. La limpieza no afectó las interfaces ni la funcionalidad.

## 8. Qué NO se tocó
- NO se tocaron `src/app/actions/assessments.ts`, `documents.ts`, ni `rubrics.ts` ya que modificar las firmas de las server actions rompía el contrato con los componentes padres de React (TypeScript fallaba en el build). Se dejaron sus warnings deliberadamente para no romper el build.
- NO se tocó MercadoPago ni la lógica de la API de checkout.
- NO se tocaron webhooks ni migraciones.
- NO se modificó `.env.local` ni Supabase remoto.

## 9. Validaciones
- `npm run lint` -> Aprobado con reducción de warnings (bajó de 33 a 16).
- `npx tsc --noEmit` -> Aprobado (0 errores).
- `npm run build` -> Aprobado (~424ms para renderización estática y Next build exitoso).

## 10. Seguridad
- Ninguna key secreta expuesta.
- Ningún parámetro malicioso inyectado.
- La rama `main` local permanece segura y estable.

## 11. Warnings restantes
- Quedan **16 warnings**.
- Se trata exclusivamente de variables declaradas intencionalmente para mantener las interfaces/firmas de TypeScript en componentes y actions legados (ej. `_req` en la ruta de checkout, o `_props` vacíos de los componentes de créditos que devuelven `null`). No representan deuda técnica crítica ni riesgo de performance.

## 12. Riesgos pendientes
Ninguno detectado. El proyecto es sustancialmente más limpio y rápido de compilar.

## 13. Próximo paso recomendado
El código ha superado todas las auditorías visuales y de código para soportar el ecosistema PROFEA+. El próximo paso lógico es la **Ejecución del Checkout Real Sandbox**, para que MercadoPago STAGING envíe el payload de éxito y actualice la base de datos otorgando los beneficios a un usuario real de prueba.
