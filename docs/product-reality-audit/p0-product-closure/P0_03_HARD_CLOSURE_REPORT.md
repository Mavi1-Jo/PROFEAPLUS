# PROFE A+ — Reporte de Hard Closure P0-03 (WhatsApp Deep-Link Real Browser E2E)

**Fecha**: 2026-09-20  
**Estado**: `CERTIFIED_HARD_CLOSURE`  
**Commit de Implementación Original**: `6cf61501c8332eb39c44c334d7b7dbd43a1cb21a`  
**Follow-up Hardening & Testing Commit**: `test(product-closure): harden and certify WhatsApp deep-link E2E`  

---

## 1. Corrección de Semántica de Evidencia

Se adopta formalmente el principio inmutable de gobierno:

$$\text{BUILD\_PASS} \neq \text{E2E\_PASS}$$

La recertificación basada únicamente en unit tests, component tests, integración real-DB y Next.js build no constituye evidencia E2E de usuario en navegador. La categoría `E2E_USER_READY` sólo es concedida tras la ejecución física y determinista de pruebas de navegador real con Playwright contra el servidor Next.js y base de datos local Supabase.

---

## 2. Resultados Playwright E2E Real (`tests/e2e/p0-03-whatsapp-deeplink.spec.ts`)

La suite fue ejecutada con Chromium headless sobre el stack real (Next.js compilado localmente con variables de entorno de Supabase local, sin llamadas de red a Meta/WhatsApp, interceptando `window.open` de forma segura).

| Caso | Escenario Evaluado | Resultado | Detalle |
| :--- | :--- | :---: | :--- |
| **Caso A** | Teléfono válido | **PASS** | Renderiza destinatario, teléfono normalizado (`+56 9 8765 4321`), preview visible, botón habilitado, URL `wa.me/56987654321?text=...` correctamente codificada, apertura **únicamente** tras clic explícito del docente en confirmación, jamás auto-send. |
| **Caso B** | Fallback copiar | **PASS** | Botón "Copiar texto" copia al portapapeles del navegador de forma autónoma sin depender de WhatsApp ni requerir configuración de canal. |
| **Caso C** | Teléfono ausente | **PASS** | No genera URL inválida. Despliega modal de captura rápida con consentimiento explícito ("Autorizo y cuento con el consentimiento del apoderado"). Guarda en `students` sólo si el docente lo autoriza expresamente. |
| **Caso D** | Teléfono inválido | **PASS** | Fail-closed determinista. Valida números con longitud insuficiente o caracteres inválidos, mostrando mensaje de error claro en el formulario y bloqueando la generación del deep-link. |
| **Caso E** | Consentimiento | **PASS** | Semántica canónica de `guardian_consent_status`: si es `REVOKED`, bloquea inmediatamente el envío con toast de canal no autorizado. Si es `PENDING`, exige confirmación explícita de consentimiento antes de permitir el deep-link. |
| **Caso F** | Tenant Isolation | **PASS** | Un docente del Tenant A no puede leer ni actualizar datos de contacto de apoderados del Tenant B (protegido por PostgreSQL RLS y Server Actions). Retorna 0 registros. |
| **Caso G** | Mobile & Desktop | **PASS** | Verificada la usabilidad completa de la interfaz en viewports Desktop (1280x720) y Mobile (390x844 - iPhone 13/14). |

**Total Pruebas Playwright**: 7 / 7 PASSED (100%)

---

## 3. Semántica del Modelo de Apoderado

- **Identificador del Modelo**: `PRIMARY_GUARDIAN_CONTACT`
- **Ubicación de Columnas**: Tabla `public.students`:
  - `guardian_name TEXT NULL`
  - `guardian_phone TEXT NULL`
  - `guardian_relationship TEXT NULL DEFAULT 'apoderado'`
  - `guardian_consent_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (guardian_consent_status IN ('GRANTED', 'REVOKED', 'PENDING'))`
- **Declaración de Alcance**: El modelo actual soporta **un único contacto de apoderado principal por estudiante**. No se presenta como soporte multi-apoderado. Extensiones futuras a múltiples apoderados deberán realizarse en una tabla normalizada separada (`student_guardians`) sin romper el contrato actual.

---

## 4. Privacidad y Seguridad del API `/api/students`

Se realizó auditoría física de la ruta `GET /api/students`:

- `WHO_CAN_CALL_API`: Exclusivamente usuarios autenticados con sesión Supabase válida. Solicitudes no autenticadas reciben HTTP `401 Unauthorized`.
- `ROLE_BOUNDARY`: Limitado a docentes autenticados del sistema escolar.
- `TENANT_BOUNDARY`: Doble capa de aislamiento:
  1. PostgreSQL RLS en la tabla `students` vinculada a `auth.uid() = user_id`.
  2. Filtro defensivo explícito en la consulta: `.eq("user_id", user.id)`.
- `FIELDS_EXPOSED`: `id, first_name, last_name, guardian_name, guardian_phone, guardian_relationship, guardian_consent_status`.
- `PII_MINIMIZATION`: Minimización estricta. No se exponen RUT de menores, notas médicas, diagnósticos PIE, notas académicas ni IDs de otros sistemas. Los datos de contacto se entregan únicamente para posibilitar la comunicación docente-familia legítima.

---

## 5. Auditoría de Logging y Privacidad en Server Actions

Se auditó físicamente la Server Action `recordWhatsAppDeepLinkOpened`:

- **Operación**: Actualiza las columnas operativas en `public.messages`:
  - `delivery_channel = 'whatsapp_deeplink'`
  - `whatsapp_opened_at = now()`
  - `draft_status = 'approved'`
  - `approved_at = now()`
- **Verificación de Sensibilidad**:
  - NO persiste el mensaje completo en logs de auditoría de terceros.
  - NO persiste el número de teléfono completo en logs no controlados.
  - NO persiste RUT ni identificadores nacionales.
  - NO expone ni guarda contenido pedagógico sensible fuera de la fila protegida por RLS del docente.
- **Resultado**: `SENSITIVE_CONTENT_IN_AUDIT_LOG=false`

---

## 6. Validación de Migración desde DB Limpia

- **Comando de Verificación**: `npx supabase db reset --local --no-seed`
- **Migración Validada**: `supabase/migrations/20260921000000_p0_guardian_contacts.sql`
- **Total Migraciones Aplicadas**: `81` (80 históricas de certificación + 1 de P0 Guardian Contacts)
- **Schema Resultante**: Columnas añadidas limpiamente en `students` y `messages`; constraint `students_guardian_consent_check` activo; políticas RLS existentes completamente preservadas.
- **`CURRENT_MIGRATION_COUNT=81`**

---

## 7. Regresión Real-DB y Calidad de Código

- **Harness Real-DB**: `npm run test:real-db`
  - 26 archivos de integración ejecutados contra PostgreSQL 15 en Docker.
  - 257 / 257 tests pasados (0 regresiones en M01-M08, billing, auth, legal, scheduler).
- **Targeted Vitest**:
  - `tests/unit/phone-utils.test.ts` (14/14 PASS)
  - `tests/unit/whatsapp-deeplink-button.test.tsx` (7/7 PASS)
  - `tests/integration/p0-whatsapp-deeplink.test.ts` (5/5 PASS)
- **TypeScript**: `npm run test:types` (0 errores).
- **Lint Ratchet**: `npm run lint:ratchet` (0 errores, 336 advertencias sobre línea base de 825).
- **Next.js Build**: `npm run build` (Compilación exitosa de 49 rutas estáticas y dinámicas).

---

## 8. Conclusión de Realidad de Producto

Todos los 8 gates requeridos para el Hard Closure han sido demostrados físicamente:

$$\text{P0-03 WhatsApp Deep-Link} \longrightarrow \mathbf{E2E\_USER\_READY}$$
