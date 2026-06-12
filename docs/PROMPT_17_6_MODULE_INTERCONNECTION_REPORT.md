# PROMPT 17.6 — Interconexión Planificación, Preparación y Evaluaciones

## 1. Objetivo
Lograr una experiencia de usuario natural y fluida conectando tres de los módulos principales del docente: "Planificación mensual/semanal", "Preparación de prueba" y "Evaluaciones", de modo que el trabajo pueda escalar linealmente de uno a otro.

## 2. Alcance
- Integrar CTAs (Call-To-Actions) contextuales.
- Leer y procesar Query Params de URL.
- Precargar en caliente (Server-Side) y de forma segura el contexto subyacente.
- Prevenir vulnerabilidades de RLS en caso de intentos de precargas ajenas.

## 3. Problema corregido
Anteriormente, los 3 módulos se comportaban como silos aislados de información. El docente debía copiar, pegar o reescribir manualmente los objetivos, asignaturas y cursos a medida que avanzaba en la creación de su material para el mes.

## 4. Flujo implementado
Se configuró un flujo de herencia de datos "Opción A + B":
1. El usuario interactúa con un CTA (`Preparar prueba` o `Crear evaluación`).
2. Se le redirige a la vista de creación con los IDs respectivos embebidos en los Search Params (`?from=...&planId=...&weekId=...`).
3. El Server Component lee los Query Params, valida la autenticidad e invoca Server Actions (`getTestPrepCreationContext` o `getTestPrepDocument`).
4. Si los IDs corresponden al usuario y devuelven data real, ésta se empaqueta en props de React (`initialPlanId`, `initialWeekId` o `initialContext`).
5. Los Formularios reciben la data, muestran un banner visual confirmando la precarga contextual y llenan los campos iniciales.

## 5. Planificación → Preparación
- **Ruta de origen:** `/app/planificacion-mensual/[id]` (Vista general o Tarjeta de Semana).
- **Ruta de destino:** `/app/preparacion-pruebas?from=monthly-plan&planId=XYZ&weekId=XYZ`
- **Componentes modificados:** `monthly-plan-detail-header.tsx`, `monthly-plan-week-card.tsx`, `preparacion-pruebas/page.tsx`, `test-prep-wizard.tsx`.

## 6. Preparación → Evaluación
- **Ruta de origen:** `/app/preparacion-pruebas/[id]` (Botones del Documento Generado o Exportación DOCX).
- **Ruta de destino:** `/app/evaluaciones?from=test-prep&testPrepId=XYZ`
- **Componentes modificados:** `test-prep-document-card.tsx`, `test-prep-export-panel.tsx`, `evaluaciones/page.tsx`, `evaluation-form.tsx`.

## 7. Contexto reutilizado
- **Planificación → Preparación:** Curso, Asignatura, Nivel, Semana base, Contenidos Propuestos, Objetivo de Semana, Título base predefinido.
- **Preparación → Evaluación:** Título de la prueba, Asignatura de la prueba, Curso base (si lo tuvo).

## 8. Seguridad/RLS
Todos los parámetros transportados por la URL actúan únicamente como un puntero ciego. Si un usuario manipula maliciosamente la URL introduciendo el `planId` o `testPrepId` de otro docente, las políticas de Row Level Security (RLS) en Supabase o el filtro del JWT denegarán de inmediato el Server Action, emitiendo un contexto nulo y redirigiendo silenciosamente a la vista en blanco (Flujo manual).

## 9. Modo independiente de cada módulo
El llenado contextual se diseñó como un extra optimista (progressive enhancement). Si los query params no existen o fallan (por eliminación concurrente o mala red), los componentes reactivos inician limpiamente en "blanco", permitiéndole al usuario ejecutar el módulo por cuenta propia, garantizando cero-bloqueos en el uso ordinario.

## 10. Archivos modificados
- `src/components/monthly-planning/monthly-plan-week-card.tsx`
- `src/components/monthly-planning/monthly-plan-detail-header.tsx`
- `src/app/app/preparacion-pruebas/page.tsx`
- `src/components/test-prep/test-prep-wizard.tsx`
- `src/components/test-prep/test-prep-document-card.tsx`
- `src/components/test-prep/test-prep-export-panel.tsx`
- `src/app/app/evaluaciones/page.tsx`
- `src/components/evaluations/evaluation-form.tsx`

## 11. Qué NO se tocó
- NO se manipuló IA/generación de modelos.
- NO se integró MercadoPago.
- NO se alteró Supabase Remoto o Migraciones.
- NO se modificó RLS ni accesos entre cuentas cruzadas.

## 12. Validaciones
- **ESLint:** 0 Errors.
- **TypeScript:** 0 Errors.
- **Next.js Build:** Optimización Exitosa.

## 13. Seguridad
- Secrets impresos: Ninguno.
- Uso de Env local: Nulo.

## 14. Riesgos pendientes
Ninguno desde la estructura funcional o base de datos. 

## 15. Próximo paso recomendado
Proceder con auditoría UX global del dashboard principal docente.
