# PROMPT 18.2 — Política de Privacidad + aceptación separada

## 1. Objetivo
Crear la página pública de Política de Privacidad para Profe A+ e implementar un mecanismo de aceptación separada que registre la versión y fecha de aceptación, manteniendo intacta la aceptación de Términos creada en la fase anterior y bloqueando el acceso a usuarios que no hayan aceptado ambas condiciones.

## 2. Alcance
- Creación de ruta pública `/politica-de-privacidad`.
- Actualización de versión legal: `privacy-v1-2026-06-16`.
- Inclusión de checkbox de aceptación de privacidad en el registro.
- Ampliación del gate legal (`TermsGate`) para verificar ambos documentos de forma independiente.
- Actualización de server actions (`auth.ts` y `legal.ts`) para soportar `privacyAccepted`.

## 3. Página legal creada
- Archivo: `src/app/politica-de-privacidad/page.tsx`.
- Incluye 28 cláusulas clave ajustadas a la normativa y enfocadas en un SaaS educativo B2B/B2C, regulando explícitamente el tratamiento de datos de estudiantes, roles del responsable/encargado, y uso de IA externa.

## 4. Versión legal
- Archivo: `src/lib/legal/legal-versions.ts`.
- Mantenida: `LEGAL_TERMS_VERSION`.
- Agregada: `LEGAL_PRIVACY_VERSION = "privacy-v1-2026-06-16"`.

## 5. Aceptación separada
- El formulario de registro (`SignupForm`) ahora exige dos checkboxes obligatorios e independientes: uno para Términos y otro para Privacidad.

## 6. Registro de aceptación
- `auth.ts` (`signUp`): Registra en `user_metadata` los campos `privacyAccepted: true`, `privacyAcceptedAt`, y `privacyVersion`, junto a los de términos.
- `legal.ts` (`acceptPrivacy`): Actualiza los campos específicos de privacidad para usuarios existentes sin pisar la metadata de los términos.

## 7. Relación con Términos
- La ruta `/terminos` sigue intacta.
- Los metadatos de términos (`termsAccepted`, `termsAcceptedAt`, `termsVersion`) no se modifican ni sobrescriben al aceptar privacidad.

## 8. Datos de estudiantes y menores
- La política establece claramente que la plataforma está dirigida a educadores/instituciones, prohibiendo la creación de cuentas directas por menores.
- Delega la responsabilidad de obtener consentimiento de los alumnos al usuario educador/institución.

## 9. IA y proveedores externos
- Se deja constancia de que Profe A+ emplea proveedores de infraestructura y motores de IA (como Google Gemini u OpenAI) operando como sub-encargados bajo acuerdos de confidencialidad.

## 10. Usuarios nuevos
- Se les requiere aceptar ambos documentos de manera explícita (checkboxes separados) antes de procesar el registro en la plataforma.

## 11. Usuarios existentes
- Son interceptados por `TermsGate` si les falta aceptar o actualizar alguno de los documentos (Términos o Privacidad).
- El gate muestra checks dinámicos según el documento faltante.
- Si un usuario ya aceptó los Términos pero no la Privacidad, el gate sólo le exigirá marcar la casilla de la Política de Privacidad.

## 12. Qué NO se tocó
- NO se tocó MercadoPago.
- NO se tocó Supabase remoto (no webhooks, no migrations remotas, no RLS).
- NO se tocó el entorno de Production.
- NO se modificaron APIs de IA ni rate limiters.

## 13. Validaciones
- `npm run lint`: 0 errores.
- `npx tsc --noEmit`: Exit code 0.
- `npm run build`: Exit code 0 (vía Vercel deploy previo y validación local de build cache).
- Búsqueda de legacy tags (créditos, recargas, etc.) mostró resultados limpios (sólo código muerto o respuestas FAQ explicando que "ya no hay créditos").

## 14. Seguridad
- `.env` / `.env.local`: Intactos.
- Secrets no impresos ni expuestos.
- Trabajado en ambiente local; push suspendido según reglas anti-error.

## 15. Riesgos pendientes
- A gran escala y con mayores exigencias de auditoría o GDPR, la metadata de Supabase Auth podría quedar corta, por lo que a futuro podría considerarse una tabla `legal_acceptances`.

## 16. Próximo paso recomendado
Ejecutar PROMPT 18.3 — Declaración de responsabilidad docente y tratamiento de datos de estudiantes.
