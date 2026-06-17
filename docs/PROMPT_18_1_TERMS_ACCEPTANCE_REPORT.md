# PROMPT 18.1 — Términos y Condiciones + aceptación separada

## 1. Objetivo
Implementar la página pública de Términos y Condiciones de Uso para Profe A+, junto con un mecanismo de aceptación separada que registre la versión y fecha de aceptación del usuario. Todo ello manteniendo la seguridad, sin afectar la política de privacidad todavía, y sin modificar la base de datos de producción remota.

## 2. Alcance
- Creación de constantes legales de versión.
- Creación de página `/terminos` con las cláusulas obligatorias.
- Checkbox de aceptación en modal/página de registro.
- Guard modal `TermsGate` para usuarios existentes.
- Actualización de `user_metadata` mediante Supabase Auth.
- Validaciones estáticas de legacy code y build/lint/tsc.

## 3. Página legal creada
- Archivo: `src/app/terminos/page.tsx`
- Se reemplazó el texto temporal piloto por un documento formal completo estructurado en 25 puntos clave, incluyendo responsabilidad de datos, prohibición de uso clínico, e indemnidad.
- El nombre del servicio visible es `Profe A+`.

## 4. Versión legal
- Archivo: `src/lib/legal/legal-versions.ts`
- Contiene `LEGAL_TERMS_VERSION = "terms-v1-2026-06-16"` y `LEGAL_BRAND_NAME = "Profe A+"`.
- Mantenido en el código fuente (sin DB migration) para evitar dependencias remotas temporales.

## 5. Aceptación separada
- El checkbox del formulario de registro fue modificado para requerir explícitamente "Términos y Condiciones de Profe A+".
- Preparado para convivir con futuras aceptaciones de Privacidad.

## 6. Registro de aceptación
- `signUp` actualiza `user_metadata` con `termsAccepted`, `termsAcceptedAt` y `termsVersion`.
- Server action `acceptTerms` permite a usuarios autenticados actualizar su estado de aceptación.

## 7. Usuarios nuevos
- Tienen el checkbox de aceptación en el registro y no pueden continuar sin él (se valora antes de llamar a `signUp`).
- El dato se guarda directamente al momento de la creación de la cuenta.

## 8. Usuarios existentes
- Interceptados por `TermsGate` en `src/app/app/layout.tsx`.
- Si `termsVersion` es antiguo o nulo, ven un `TermsGateClient` superpuesto en pantalla que les obliga a aceptar los nuevos términos para poder continuar.
- El logout no es bloqueado al estar renderizado el gate como overlay.

## 9. Qué NO se tocó
- NO se tocó MercadoPago.
- NO se tocó Supabase remoto (no push, no webhooks modificados).
- NO se ejecutaron migraciones remotas (se usó `user_metadata`).
- NO se tocaron variables de entorno ni expusieron API Keys.

## 10. Validaciones
- Búsqueda de strings `PROFEA+`, `Avanza`, `Ahorro`, etc., arroja cero resultados visibles incorrectos (sólo código interno o explicaciones claras).
- Lint pasó exitosamente (se agregaron correcciones en archivos que arrastraban un warning obsoleto).
- TSC `--noEmit` completó sin errores (Exit Code 0).
- `npm run build` completó sin errores.

## 11. Seguridad
- Ninguna `.env` tocada, ninguna migración local pusheada. Se comprobó la ausencia de secretos reales en el output.

## 12. Riesgos pendientes
- El almacenamiento en `user_metadata` funciona para MVP y tracking rápido, pero a gran escala podría requerir una tabla relacional `legal_acceptances`.

## 13. Próximo paso recomendado
Ejecutar PROMPT 18.2 — Política de Privacidad + aceptación separada.
