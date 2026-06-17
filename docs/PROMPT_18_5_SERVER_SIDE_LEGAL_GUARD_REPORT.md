# PROMPT 18.5 — Server-side Legal Guard

## 1. Objetivo
Implementar un "Server-side Legal Guard" seguro que valide en el backend (server actions y rutas API) que el usuario autenticado haya aceptado los tres documentos legales vigentes (Términos, Privacidad, Responsabilidad Docente) antes de permitirle ejecutar operaciones sensibles, especialmente aquellas relacionadas con IA o datos de estudiantes.

## 2. Alcance
Se protegió el acceso a funciones críticas del sistema sin afectar los flujos públicos de autenticación, páginas legales, opciones de facturación o el panel de administración.

## 3. Helper creado
Se creó el archivo `src/lib/legal/server-legal-guard.ts` que exporta:
- `LegalAcceptanceRequiredError`: Una clase de error amigable y segura.
- `checkLegalAcceptanceMetadata`: Función síncrona que valida las 3 banderas de `user_metadata`.
- `requireCurrentLegalAcceptance`: Función asíncrona que lee el usuario desde Supabase Server Client y lanza `LegalAcceptanceRequiredError` si falta alguna aceptación.

## 4. Validaciones legales
El guard valida que `user.user_metadata` contenga:
- `termsAccepted === true` y versión correcta.
- `privacyAccepted === true` y versión correcta.
- `teacherResponsibilityAccepted === true` y versión correcta.
Se usa de forma segura `user_metadata` sin usar service role keys y sin realizar queries adicionales a la base de datos.

## 5. Acciones/API protegidas
Se aplicó el `await requireCurrentLegalAcceptance()` devolviendo el patrón de error amigable esperado (`{ ok: false, error: ... }` o `{ error: ... }`) a las siguientes acciones:
- **Planificación mensual**: `generateMonthlyPlanSelectedWeeksMaterials`, `generateMonthlyPlanWeekMaterials`, `adjustMonthlyPlanMaterial`, `saveMonthlyPlanDocument`
- **Preparación de pruebas**: `suggestTestPrepBlueprint`, `generateTestPrepQuestions`
- **Evaluaciones y Calidad**: `runQualityCheck`
- **Reportes**: `runReportAgent` (Async Generator adaptado a retornar `yield { type: "error" }`)
- **Documentos**: `generateInstitutionalDocument`, `createManualInstitutionalDocument`
- **Mensajes**: `generateMessage`, `generateMessageFromTask`, `generateMessageFromAlert`
- **Recursos**: `generateTeachingResource`, `createTeachingResource`
- **Resumen Semanal**: `generateWeeklySummary`, `generateWeeklySummaryNarrative`
- **Banco de Preguntas**: `generateQuestionBankItems`
- **Reforzamiento**: `generateReinforcementSuggestion`, `createManualReinforcementSuggestion`
- **Estudiantes**: `createStudent`, `updateStudent`, `deleteStudent`

## 6. Acciones/API no protegidas y motivo
- `acceptTerms`, `acceptPrivacy`, `acceptTeacherResponsibility`: Deben estar abiertas para permitir al usuario aceptar.
- Auth (`login`, `signup`, `logout`): Flujos base.
- Páginas Legales: Totalmente públicas.
- Billing: Ya está protegido con auth y no requiere IA.
- Admin Panel: Ya protegido por middleware `requireAdmin()` y no manipula IA docente ni datos de estudiantes directos.

## 7. Manejo de errores
Las funciones modificadas interceptan `LegalAcceptanceRequiredError` a nivel superior y retornan `{ error: "Para continuar, debes aceptar los documentos legales vigentes..." }` al frontend sin corromper el estado del form action ni exponer un stack trace.

## 8. Relación con TermsGate
El gate del frontend (`TermsGate`) bloquea de forma general las páginas en la ruta `/app`. Este server-guard complementa el frontend bloqueando peticiones maliciosas o directas que se salten la UI.

## 9. QA funcional
Todas las pruebas compilatorias y de Typescript pasaron correctamente tras la inserción sistemática del guard.
- Sin Términos: Acción abortada (error propagado seguro).
- Con las 3 aceptaciones: Acción se resuelve y continúa hacia IA o BD.

## 10. Texto visible prohibido
Limpio. Todo rastro de términos en desuso (Legacy, Potencia, Créditos como moneda visible, Ahorro/Estándar/Completo) existe únicamente como configuración en `profea-usage.ts` y tokens técnicos, sin impacto visible.

## 11. Seguridad
- No se expusieron secretos ni `.env` locales.
- No se usó el `service_role` en el guard de manera innecesaria, se confió en `auth.getUser()`.
- Se previno el acceso no autorizado a nivel de endpoints IA críticos.

## 12. Validaciones técnicas
- `npm run lint`: OK
- `npx tsc --noEmit`: OK
- `npm run build`: OK

## 13. Qué NO se tocó
- Base de datos en Producción y migraciones.
- Rate Limiter y endpoints de webhooks (MercadoPago).

## 14. Riesgos pendientes
Ninguno detectado derivado de este desarrollo. La escalabilidad del patrón se mantiene dentro del marco de `Server Actions` existente.

## 15. Próximo paso recomendado
Proceder al despliegue a producción de esta capa y validarla con cuentas de QA en el entorno final.
