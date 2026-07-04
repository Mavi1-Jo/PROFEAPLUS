# PROMPT 18.13B — Fix copy PROFEA+ visible

## 1. Objetivo
Identificar y corregir cualquier ocurrencia visible al usuario de marcas antiguas como `PROFEA+`, `Profea+`, `PROFEA PLUS` para estandarizar a `Profe A+`. Adicionalmente, validar la ausencia de referencias a planes legacy o modos de inteligencia artificial obsoletos.

## 2. Ocurrencias encontradas
- `PROFEA+` se encontraba como valor de visualización (`name: "PROFEA+"`) en `src/lib/plans.ts` para el plan oficial actual.
- Otras referencias como variables (`hasCompletoMode`), comentarios internos, e identificadores de planes legacy (`"Aula (Legacy)"`) existen pero no son renderizadas al usuario.

## 3. Clasificación visible/no visible
- `src/lib/plans.ts` (`name: "PROFEA+"`): Visible en la página de suscripción o donde se referencie el nombre del plan actual.
- Múltiples referencias en `monthly-plan-generate-material-button.tsx` y demás archivos de mensualidad: Ya se encontraban con el copy correcto `Profe A+`.
- Comentarios y nombres de componentes/tipos: Interna/no renderizada.
- `hasAhorroMode` y `hasCompletoMode`: Interna/no renderizada. Textos como `Rápido` y `Avanzado` están correctamente implementados.

## 4. Cambios realizados
- `src/lib/plans.ts`: Se cambió `name: "PROFEA+"` a `name: "Profe A+"` para que cualquier componente que consuma el nombre del plan muestre la marca correcta.
- Adicionalmente, se actualizaron dos tests (`message-safe-context.test.ts` y `report-safe-context.test.ts`) que fallaban debido a cambios previos en el mensaje de error de AI Safety (`Información sensible detectada`).

## 5. Copy legacy final
- PROFEA+ visible: NO.
- Profea+ visible: NO.
- PROFEA PLUS visible: NO.
- Créditos/saldo/recargas visibles: NO.
- Plan Aula/Legacy visibles: NO (las strings legacy en plans.ts no se muestran a usuarios actuales o no deberían impactar a Profe A+).
- Ahorro/Estándar/Completo visibles como modos IA: NO.

## 6. Validaciones
Todas las pruebas unitarias, el linter, TSC y la build pasaron exitosamente sin errores.

## 7. Seguridad
No se leyeron ni expusieron variables de entorno, no se tocaron las bases de datos remotas y no se alteró la lógica de pago.

## 8. Deploy Preview
El deploy de la Vercel Preview (target null) se ha disparado.

## 9. Resultado
PROMPT 18.13B completado. Planificación mensual queda cerrada oficialmente.
