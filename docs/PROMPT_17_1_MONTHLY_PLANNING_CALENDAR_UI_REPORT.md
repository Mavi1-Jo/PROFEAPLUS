# PROMPT 17.1 — Calendario visual planificación mensual

## 1. Objetivo
Rediseñar la vista de planificación mensual de PROFEA+ para convertir el antiguo mapa de semanas de listas verticales y pesadas a un tablero visual limpio y docente tipo "Calendario/Dashboard".

## 2. Alcance
- Creación de componente `MonthlyPlanCalendarView`.
- Rediseño y simplificación extrema de `MonthlyPlanWeekCard`.
- Optimización de `MonthlyPlanProgressSummary` a 4 métricas concretas.
- No se modificó la lógica backend de IA ni base de datos.

## 3. Problema UX corregido
El diseño anterior de las semanas no permitía visualizar de un vistazo rápido el estado de progreso ni los materiales generados. Los contenidos largos dominaban la pantalla. Ahora, la vista es compacta y oculta la densidad de datos tras un botón de expansión local, dando predominancia al título de la clase y los materiales generados.

## 4. Calendario / tablero implementado
Se construyó una grilla responsiva de tarjetas (`grid-cols-1 md:grid-cols-2 xl:grid-cols-3`) que permite tener muchas semanas sin scrollear eternamente.

## 5. Materiales y clases visibles
Los materiales (Guías, pautas, etc.) ahora están visibles de inmediato dentro de cada tarjeta sin necesidad de expandir menús (si existen). Si no existen, se indica explícitamente y se habilita el botón de generarlos.

## 6. Avance mensual
El resumen superior (`MonthlyPlanProgressSummary`) ahora presenta 4 datos directos:
- Semanas planificadas
- Semanas generadas
- Materiales creados
- Pendientes

## 7. Estados visuales
Mantenimiento estricto del mapeo de badges colorizados para: Propuesta, Aprobada, Generada, En uso, etc. 

## 8. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/components/monthly-planning/monthly-plan-progress-summary.tsx` | Simplificado a 4 métricas principales. |
| `src/components/monthly-planning/monthly-plan-calendar-view.tsx` | [NUEVO] Wrapper de grilla y filtros. |
| `src/components/monthly-planning/monthly-plan-week-card.tsx` | Rediseño estructural para grilla, expansión manual de detalles y materiales siempre visibles. |
| `src/app/app/planificacion-mensual/[id]/page.tsx` | Implementación del nuevo componente de Calendario. |

## 9. QA visual
- Vista calendario/tablero: OK
- Semanas visibles: OK
- Clases/Foco visible: OK
- Materiales visibles: OK
- Avance mensual: OK
- Estados visuales: OK
- Mobile responsive: OK

## 10. Qué NO se tocó
- IA/generación
- MercadoPago
- Supabase remoto
- Migraciones
- Production
- Rate limiter

## 11. Validaciones
- `npm run lint`: OK (0 errores, 27 warnings de vars no usadas en app legacy)
- `npx tsc --noEmit`: OK
- `npm run build`: OK

## 12. Seguridad
- `.env.local` leído: NO
- Secrets impresos: NO
- Push realizado: NO

## 13. Riesgos pendientes
Ninguno por el momento. La estructura es 100% retrocompatible con la DB actual.

## 14. Próximo paso recomendado
Continuar con **PROMPT 17.2** (Buscador client-side en "Mis planificaciones") para terminar el bloque de UX de esta sección.
