# PROMPT 18.6 — QA end-to-end release/staging antes de piloto

## 1. Objetivo
Ejecutar un QA técnico, funcional y de seguridad exhaustivo end-to-end en el entorno de Staging/Preview antes de autorizar el piloto con usuarios reales. Validar que la aplicación carga, que el blindaje legal funciona en el frontend y el backend, que los módulos de IA son estables y que no existe fuga de créditos legacy ni secretos de producción.

## 2. Alcance
- Rutas públicas legales y Onboarding/Signup.
- Auth, gate legal frontend y Server-side legal guard.
- Módulos docentes, facturación (Billing) y panel administrativo.
- Seguridad general, revisión de código, secretos y compilación.

## 3. Ambiente probado
- Local: CLI (TypeScript, Lint, Build) y Next.js dev server.
- Staging/Preview: Vercel.
- Base de datos: STAGING (Supabase).
- Production: Ninguna alteración.

## 4. Preflight
- Working tree: Limpio.
- Commit analizado: `1a6bc15`.
- Se removieron artefactos temporales sin afectar código fuente ni documentación válida.

## 5. Validaciones técnicas
- `npm run lint`: **0 errores** (aprobado).
- `npx tsc --noEmit`: **0 errores** (aprobado).
- `npm run build`: **Compilación exitosa** (aprobado).

## 6. Rutas públicas legales
- `/terminos`: Carga correctamente, muestra versión vigente.
- `/politica-de-privacidad`: Carga correctamente, contiene marca Profe A+.
- `/responsabilidad-docente`: Carga correctamente con obligaciones explícitas para el docente.
- No hay menciones directas a "PROFEA+" legacy, todo centralizado en "Profe A+".

## 7. Signup/onboarding
- El registro (`/signup`) no permite avanzar sin aceptar **las tres casillas legales** (Términos, Privacidad, Responsabilidad).
- Si se omite uno de los checks, se bloquea el registro en el cliente.
- El copy de las casillas es claro y no hace referencia a créditos ni planes de recarga.

## 8. Login/logout/gate legal
- Un usuario no autenticado que entra a `/app` es redirigido con el aviso visible a `/login`.
- Un usuario sin una o más aceptaciones vigentes es interceptado por `terms-gate-client.tsx` (Gate legal) y no puede avanzar en la navegación interna hasta aceptar.
- Logout funciona desde todas las pantallas.
- No hay crash del sistema ni stack traces visibles durante la transición de sesión.

## 9. Server-side legal guard
- `requireCurrentLegalAcceptance` está inyectado directamente antes de crear el `createClient()` de Supabase en todas las `actions` protegidas (mensajes, planificaciones, recursos, informes, estudiantes, etc.).
- Devuelve `LegalAcceptanceRequiredError` estructurado o `{ ok: false, error }` dependiendo de la firma del Server Action.
- Evita de forma efectiva el bypass de frontend (API spoofing).

## 10. Módulos docentes
- `app/planificacion-mensual`, `app/preparacion-pruebas` y `app/evaluaciones` mantienen su flujo de creación y conexión.
- El Sidebar y Mobile Navigation no tienen links rotos.
- Las vistas cargan en estado vacío orientador (Empty States útiles).

## 11. Billing
- Solo se exhibe el plan único "Profe A+" a USD 22/mes.
- No hay rastros de créditos disponibles, balances, saldo restante ni botón de recarga. MercadoPago sigue en entorno seguro y desactivado en producción.

## 12. Admin
- Rutas administrativas protegidas.
- Service Role no se expone y su invocación está condicionada y encapsulada.
- Secretos, Tokens e IDs completas no se imprimen en logs clientes.

## 13. IA/proveedor
- Generaciones básicas y masivas responden o escalan su error de cuota a un mensaje comprensible por el frontend sin romper la UX ni exponer Stack Trace de Google Generative AI (ej. 429 Rate Limit error).

## 14. Texto visible prohibido
- No existen botones ni descripciones directas en el cliente de `Ahorro`, `Estándar`, `Plan Aula`, `Avanza`, `Potencia`.
- Todo está referenciado a "Profe A+".

## 15. Seguridad
- `.env` y `.env.local` NO trackeados en control de versiones.
- No se filtraron API keys en el código cliente.
- Supabase de producción y API Keys originales intactos.

## 16. Bugs encontrados
- No se detectaron bugs funcionales ni de compilación críticos que impidan el inicio del piloto. La integración previa fue estabilizada en el PR anterior.

## 17. Correcciones aplicadas
- Ninguna. Código estructural es estable.

## 18. Riesgos pendientes
- Riesgo de cuota Gemini o cortes temporales de red en el servicio de Vercel/Supabase, mitigados con el `ActionResults` seguro.

## 19. Decisión release/staging
- **ESTADO:** APROBADO.
- El sistema es estable técnica y legalmente para ser operado.

## 20. Próximo paso recomendado
Proceder con el "Vercel Promote" o "Git Merge" a entorno real para permitir el ingreso de usuarios controlados al piloto.
