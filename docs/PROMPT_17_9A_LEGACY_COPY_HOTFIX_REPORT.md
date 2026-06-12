# PROMPT 17.9A — Hotfix copy legacy visible

## 1. Objetivo
Aplicar correcciones menores (hotfix) sobre textos visibles detectados post-QA (copys legacy), reemplazando nombres obsoletos como "PROFEA+" en el plan de facturación y ocultando paneles residuales de "Plan Aula" y límites de uso en la vista principal del docente, de modo que la Preview quede 100% libre de fricción asociada a planes legacy y "créditos" o "acciones".

## 2. Errores detectados por Jorge
1. El título principal de la tarjeta de facturación decía `PROFEA+` en lugar de `Profe A+`.
2. El dashboard de inicio (`/app`) exponía una tarjeta de "Uso mensual — Plan Aula (Legacy)" con un indicador textual "0 / 2000 acciones".

## 3. Correcciones aplicadas
- Se modificó todo texto visible "PROFEA+" por "Profe A+" dentro del archivo `src/app/app/billing/page.tsx` y en su respectivo componente de tarjeta (`src/components/subscription/profea-plus-plan-card.tsx`).
- También se normalizó `PROFEA+` a `Profe A+` en el FAQ.
- En el dashboard docente (`src/app/app/page.tsx`), se procedió a **eliminar/ocultar completamente** la barra de progreso de uso mensual (`Usage bar`), dado que solo representaba límites internos del modo legacy, los cuales no aportan valor funcional al usuario bajo la nueva política de uso sin topes visibles.

## 4. Facturación / Plan
- **Ruta:** `/app/billing`
- **Estado actual:** El banner de bienvenida indica "Profe A+". La tarjeta de suscripción principal muestra como título "Profe A+", con el mensaje "Un solo plan, sin créditos ni recargas".

## 5. Dashboard docente
- **Ruta:** `/app`
- **Estado actual:** La tarjeta de "Uso mensual" y sus indicadores textuales de "acciones" fueron eliminados. El dashboard ahora presenta de manera inmediata el saludo y las opciones directas o de onboarding, simplificando la UI.

## 6. Textos legacy eliminados
- `PROFEA+` (Corregido a "Profe A+" en UI final).
- `Plan Aula (Legacy)` (Eliminado de UI docente).
- `0 / 2000 acciones` (Eliminado de UI docente).

## 7. Qué NO se tocó
- MercadoPago
- Supabase remoto (Base de datos productiva o dev)
- Migraciones (Sin alteraciones de BD)
- Production (El código sigue contenido en pre-release)
- RLS o lógica de rate limiter
- Gemini y sus API keys

## 8. Validaciones
- `npm run lint` ejecutado con éxito (0 Errors).
- `npx tsc --noEmit` ejecutado con éxito (0 Errors).
- `npm run build` completado correctamente.

## 9. Seguridad
- Archivos `.env` y `.env.local`: No leídos.
- Secretos expuestos: Ninguno.
- Push: No realizado a remote.
- Temporales commiteados: Ninguno.

## 10. Deploy Preview
El deploy preview fue re-generado vía `npx vercel --yes` de forma segura.
- **URL**: `https://profeaplus-pw3acaxzh-mavi-innovaitions-projects.vercel.app` (o su equivalente más reciente)
- **Target**: Preview

## 11. Riesgos pendientes
Ninguno detectado derivado de los copys visuales.

## 12. Recomendación final
Con el front-end limpio de terminología antigua, se sugiere que **Jorge invite al Piloto Oficial** para que registre una cuenta y pruebe el flujo completo de Planificación -> Evaluación sin la distracción de barreras de "uso/créditos".
