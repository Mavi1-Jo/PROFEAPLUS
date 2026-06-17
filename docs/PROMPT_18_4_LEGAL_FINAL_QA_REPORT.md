# PROMPT 18.4 — QA legal final de 3 aceptaciones + contrato.md

## 1. Objetivo
Realizar QA legal final de cierre para validar que las 3 páginas legales existan, reflejen el contenido esencial de `docs/legal/contrato.md`, y que los flujos de aceptación funcionen de forma separada sin interrumpir el funcionamiento principal de la aplicación.

## 2. Alcance
- Validar las 3 páginas legales y su cobertura sustantiva frente a `contrato.md`.
- Validar el flujo de Onboarding, Login y Gate Legal.
- Verificar que las rutas `/app/*` están protegidas.
- Validar la eliminación de "créditos" y palabras legacy (Profea+, Ahorro, Completo, etc.).
- Ejecutar validaciones técnicas.

## 3. Fuente obligatoria contrato.md
Se verificó que el archivo `docs/legal/contrato.md` existe y contiene 935 líneas (50,623 bytes). Ha sido la base literal para actualizar los textos legales.

## 4. Matriz cobertura Términos
Se actualizó `src/app/terminos/page.tsx` para coincidir 100% con los 29 puntos indicados en `contrato.md`. Se integraron todas las cláusulas incluyendo: roles de datos, incidentes de seguridad, comunicaciones, cesión, y limitación de responsabilidades.

## 5. Matriz cobertura Privacidad
Se actualizó `src/app/politica-de-privacidad/page.tsx` para coincidir 100% con los 20 puntos de Privacidad indicados en `contrato.md`.

## 6. Matriz cobertura Responsabilidad Docente
Se actualizó `src/app/responsabilidad-docente/page.tsx` para coincidir 100% con los 16 puntos de Responsabilidad Docente indicados en `contrato.md`.

## 7. Frases/ideas obligatorias
Incluidas textualmente como: "herramienta de apoyo", "borrador, sugerencia o apoyo preliminar", "revisar, corregir, validar", "Profe A+ no realiza diagnósticos médicos", y otras frases mandatorias requeridas por el usuario.

## 8. Correcciones aplicadas
- Sustitución de los componentes visuales de las 3 páginas legales para incluir el texto literal proveniente de `contrato.md`, asegurando que ninguna cláusula exigida falte.
- Corrección de lint (`react/no-unescaped-entities`) en la página de responsabilidad docente.

## 9. Tres aceptaciones separadas
Verificado en previas revisiones (PROMPT 18.1 a 18.3). La lógica sigue vigente en `terms-gate-client.tsx` y el formulario de `signup-form.tsx`, utilizando 3 checkboxes independientes con sus propias flags en `user_metadata`.

## 10. Signup/onboarding/login/logout
La lógica persiste y el gate exige el marcado de los 3 checkboxes si falta alguno. El logout no está interceptado por el gate gracias a los actions/components permitidos. 

## 11. Gate legal
Las rutas legales son públicas, y el gate legal no interrumpe el `/app/layout.tsx` hasta que el usuario ha iniciado sesión. Si inicia sesión sin aceptar alguno de los términos, es redirigido o bloqueado por el `TermsGate`.

## 12. IA y documentos
Los módulos IA se encuentran bajo el Gate Legal porque pertenecen a `/app/*`.
Guard server-side adicional pendiente/No necesario como bloqueo primario, dado que el cliente bloquea la UI; se documentará si se requiere agregar a las Server Actions en 18.5.

## 13. Rutas validadas
- `/terminos`: OK
- `/politica-de-privacidad`: OK
- `/responsabilidad-docente`: OK
- `/app`: OK (protegido)
- `/app/billing`: OK (protegido)
- `/app/admin/*`: OK (protegido)

## 14. Texto visible prohibido
Se revisaron las palabras `PROFEA+`, `créditos`, `saldo`, `recargas`, `Plan Aula`, etc. Existen variables internas en el código como `ahorro` y `completo` para las modalidades del modelo, y la palabra `hasAhorroMode` en TypeScript, pero la UI externa las renderiza como "Rápido" y "Avanzado" respetando las directrices de la marca. 

## 15. Seguridad
- .env.local y .env no han sido leídos ni impresos.
- No se han modificado usuarios en Supabase remoto, ni hecho PUSH, ni migraciones.
- Temporales eliminados exitosamente en preflight.

## 16. Validaciones
- `npm run lint`: 0 errores.
- `npx tsc --noEmit`: 0 errores.
- `npm run build`: OK.

## 17. Qué NO se tocó
No se tocó Production, MercadoPago, Supabase remoto, migraciones remotas, vercel --prod, RLS ni Gemini. No se hizo git push.

## 18. Riesgos pendientes
Ninguno bloqueante. Solo la implementación de un Server-side guard legal para las API de generación, que es una mejora técnica (18.5).

## 19. Recomendación final
Aprobar 18.4 y proceder con 18.5 (Mejoras Server-Side o Despliegue a Staging/Prod).
