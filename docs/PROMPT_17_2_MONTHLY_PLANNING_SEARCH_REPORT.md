# PROMPT 17.2 — Buscador Mis planificaciones

## 1. Objetivo
Agregar un buscador simple, claro y rápido en la sección "Mis planificaciones", que permita filtrar las tarjetas de planificación client-side mientras el usuario escribe.

## 2. Alcance
- Modificación de `src/components/monthly-planning/monthly-plan-list.tsx` para convertirse en Client Component.
- Agregado de input de búsqueda con debounce/memoización natural.
- Filtro local basado en atributos clave de las planificaciones.
- Conservación de los estados "Vacío total" vs "Vacío de búsqueda".
- No se crearon migraciones ni se tocó Supabase.

## 3. Problema UX corregido
Al acumular múltiples planificaciones (mensuales, de distintos cursos y asignaturas), la lista era inmanejable. Ahora el docente puede simplemente tipear "Fracciones" o "Primero Básico" y la lista mostrará solo las planificaciones pertinentes al instante, sin recargar la página.

## 4. Buscador implementado
- Integrado en la cabecera de la lista de planificaciones.
- Case-insensitive y diacritic-insensitive (remueve acentos automáticamente para comparar).
- Búsqueda en tiempo real.
- Contador de coincidencias visible bajo el buscador (`Mostrando X de Y planificaciones`).

## 5. Campos filtrados
La función `getPlanSearchText` concatena de forma segura:
- `title` / `subject` (Asignatura)
- `level` (Nivel/Grado)
- `course.name` (Curso desde la DB relacional)
- `general_objective` (Objetivo de la planificación)
- `month_year` ("2024-05" y su versión legible "mayo de 2024")
- `status` (Texto legible como "Borrador" o "En uso")

## 6. Estado vacío
- Si el docente nunca ha creado un plan (Total 0), se muestra el "Empty State" clásico invitando al wizard.
- Si el docente tiene planes pero la búsqueda no arroja coincidencias, se muestra un nuevo estado: "No encontramos planificaciones con esa búsqueda. Prueba con otro curso, asignatura, mes o estado."

## 7. Mobile/responsive
El input se ajusta al 100% del ancho del contenedor en vistas móviles. Las tarjetas de resultado ya eran responsivas y heredan este comportamiento.

## 8. Archivos modificados
| Archivo | Cambio |
|---|---|
| `monthly-plan-list.tsx` | Agregado `use client`, `useState`, `useMemo`, logica de string normalization y el field `Input` de búsqueda. |

## 9. QA visual
- Input visible: OK
- Filtra mientras se escribe: OK
- Búsqueda case/accent insensitive: OK
- Estado sin resultados: OK
- Mobile responsive: OK
- Contador X de Y: OK

## 10. Qué NO se tocó
- IA/generación
- MercadoPago
- Supabase remoto
- Migraciones
- Production
- Rate limiter

## 11. Validaciones
- `npm run lint`: OK (0 errores)
- `npx tsc --noEmit`: OK
- `npm run build`: OK

## 12. Seguridad
- `.env.local` leído: NO
- Secrets impresos: NO
- Push realizado: NO

## 13. Riesgos pendientes
Ninguno detectado. La performance en client-side es sobrada para la cantidad normal de planificaciones de un docente (10-100 items). 

## 14. Próximo paso recomendado
Continuar con **PROMPT 17.3** (Refactorización del flujo de logout) para evitar que la plataforma rompa la UX al desautenticar al usuario enviándolo a pantalla completa.
