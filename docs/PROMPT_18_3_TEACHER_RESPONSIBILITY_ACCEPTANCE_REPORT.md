# PROMPT 18.3 — Declaración de responsabilidad docente + aceptación separada

## 1. Objetivo
Añadir una tercera capa legal a Profe A+ introduciendo la Declaración de Responsabilidad Docente y Uso de Datos de Estudiantes, garantizando que el usuario asuma explícitamente la responsabilidad por los datos que ingresa, respete la privacidad de los menores, y se comprometa a revisar humanamente todo contenido generado por IA antes de su uso.

## 2. Alcance
- Creación de ruta pública `/responsabilidad-docente`.
- Actualización de versión legal: `teacher-responsibility-v1-2026-06-16`.
- Inclusión de un tercer checkbox de aceptación en el registro.
- Ampliación del gate legal (`TermsGate`) para requerir los 3 documentos.
- Actualización de server actions (`auth.ts` y `legal.ts`) para soportar la nueva metadata.

## 3. Página/anexo creado
- Archivo: `src/app/responsabilidad-docente/page.tsx`.
- Incluye 25 cláusulas que regulan la responsabilidad del usuario, obligan a la revisión humana, prohíben el diagnóstico clínico, y advierten que la IA entrega borradores.

## 4. Versión legal
- Archivo: `src/lib/legal/legal-versions.ts`.
- Mantenidas: `LEGAL_TERMS_VERSION` y `LEGAL_PRIVACY_VERSION`.
- Agregada: `LEGAL_TEACHER_RESPONSIBILITY_VERSION = "teacher-responsibility-v1-2026-06-16"`.

## 5. Tercer checkbox separado
- El formulario de registro (`SignupForm`) ahora exige un tercer checkbox obligatorio, sumando un total de tres aceptaciones independientes (Términos, Privacidad, Responsabilidad).

## 6. Registro de aceptación
- `auth.ts` (`signUp`): Registra en `user_metadata` los campos `teacherResponsibilityAccepted: true`, `teacherResponsibilityAcceptedAt`, y `teacherResponsibilityVersion`.
- `legal.ts` (`acceptTeacherResponsibility`): Nueva server action para actualizar la metadata sin borrar términos ni privacidad.

## 7. Gate final de 3 aceptaciones
- El componente `TermsGate` exige que el usuario haya aceptado la última versión de Términos, Privacidad y Responsabilidad Docente.
- El cliente `TermsGateClient` renderiza de manera dinámica solo los checkboxes de los documentos faltantes o desactualizados.

## 8. Gate en IA y carga de documentos
- Quedó cubierto por el `TermsGate` general a nivel de layout en `/app`. Como la app completa requiere aceptar esta declaración para interactuar con la plataforma, no fue necesario inyectar validaciones repetitivas en cada componente de IA, reduciendo el riesgo de romper flujos. (Pendiente revisión de seguridad estricta server-side para fase QA 18.4).

## 9. Usuarios nuevos
- Se les requiere aceptar los 3 documentos explícitamente mediante checkboxes separados antes de poder registrarse.

## 10. Usuarios existentes
- Son bloqueados por el `TermsGate` global al intentar navegar en `/app`. Se les pide que marquen solo la casilla del anexo faltante (Responsabilidad Docente) para poder continuar.

## 11. Relación con Términos y Privacidad
- La metadata se maneja por separado (`termsAccepted`, `privacyAccepted`, `teacherResponsibilityAccepted`), conviviendo armónicamente en el JSON de Supabase. Ninguna sobreescribe o anula a la otra.

## 12. Qué NO se tocó
- NO se tocó MercadoPago.
- NO se tocó Supabase remoto (no webhooks, no migrations remotas, no RLS).
- NO se tocó el entorno de Production.
- NO se modificaron APIs de IA ni rate limiters.

## 13. Validaciones
- `npm run lint`: 0 errores.
- `npx tsc --noEmit`: Exit code 0.
- `npm run build`: Exit code 0.

## 14. Seguridad
- `.env` / `.env.local`: Intactos.
- Secrets no impresos ni expuestos.
- Trabajado en ambiente local; push suspendido según reglas anti-error.

## 15. Riesgos pendientes
- QA legal final (18.4) para validar a nivel profundo que los 3 checkboxes funcionan correctamente a lo largo de todo el ciclo de vida sin afectar la UX global.

## 16. Próximo paso recomendado
Ejecutar QA legal final 18.4 para validar que las 3 aceptaciones funcionan sin romper onboarding, login, IA ni módulos docentes.
