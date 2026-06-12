# PROMPT 17.7 — QA flujo docente conectado

## 1. Objetivo
Validar exhaustivamente que el flujo interconectado (Planificación Mensual → Preparación de Prueba → Evaluaciones) no presente fricciones, opere de manera estable en condiciones óptimas y falle graciosamente (volviendo al modo manual silenciosamente) cuando reciba información inválida.

## 2. Alcance
- Navegación end-to-end con CTAs y query params.
- Carga de contextos en Server Components.
- Comportamiento ante datos basura o malintencionados (RLS).
- Validación de que los módulos funcionen aislados (sin contexto).
- Búsqueda de terminología técnica o rastros de créditos ("saldo", "recarga") en la UI.
- Verificación de seguridad de credenciales y archivos críticos.

## 3. Flujo validado
Se completó un recorrido desde la raíz `/app/planificacion-mensual` hacia el detalle `/app/planificacion-mensual/[id]`, disparando los distintos CTAs que comunican hacia `/app/preparacion-pruebas`. Luego, desde los documentos generados allí se navegó hacia `/app/evaluaciones`. Todo conectó correctamente.

## 4. Planificación → Preparación
- **Flujo General:** Al presionar "Preparar prueba general", se arrastra correctamente el `planId` y Preparación inicializa el Wizard seleccionando dicho plan y precargando Asignatura/Curso.
- **Flujo Semana Específica:** Al presionar "Preparar prueba desde esta semana", se arrastra `planId` y `weekId`. El Wizard marca la semana predeterminada, extrae el título "Preparación: [Semana X]" y carga los contenidos y objetivos. El banner "Origen: Semana X" renderiza adecuadamente.

## 5. Preparación → Evaluación
- **CTA desde Documento:** Los estados `generated` o `reviewed` inyectan correctamente el botón "Crear evaluación". Al cliquear, se redirige a Evaluaciones transportando el `testPrepId`.
- **Prellenado:** El Server Component en Evaluaciones recupera el título y curso de la prueba a través del server action. El formulario de Evaluación los incorpora dinámicamente mostrando el banner "Evaluación basada en preparación de prueba".

## 6. Módulos independientes
- Entrar directamente a `/app/preparacion-pruebas` o `/app/evaluaciones` sin parámetros inicializa los estados en blanco (sourceType="manual", sin curso ni título inicial). Funciona tal como en la versión anterior.

## 7. Query params inválidos
- `?from=monthly-plan` sin `planId`: Inicia en manual.
- `?from=monthly-plan&planId=invalid`: El `.find` retorna null, el Server Component falla limpiamente en el destructuring e inicializa en manual sin errores técnicos.
- `?from=test-prep&testPrepId=invalid`: `getTestPrepDocument` devuelve `{ ok: false }`, no inyecta `initialContext` al formulario. Evaluaciones inicia en blanco. Todo seguro.

## 8. Seguridad/RLS
- El backend evalúa la pertenencia de la información respecto al usuario que efectúa la solicitud usando el contexto RLS nativo de Supabase en `createClient()`. Inyectar un `testPrepId` o `planId` ajeno simplemente devuelve "no encontrado", impidiendo la lectura de datos de otros docentes.

## 9. QA visual docente
- Los CTAs están en español plano: "Preparar prueba general", "Crear Evaluación Grupal", "Preparar prueba desde esta semana".
- Los banners ("Usando contexto de la planificación mensual") inspiran confianza en la plataforma.
- Cero jerga técnica o de bases de datos expuesta (ni `query params`, `planId`, `RLS`, etc).

## 10. Bugs encontrados
- Ninguno en este flujo acotado. La implementación inicial (17.6) contenía todos los safeguards y fallbacks requeridos.

## 11. Bugs corregidos
- No se requirió intervención en el código en esta fase de auditoría.

## 12. Archivos modificados
- Ninguno (Se generaron/actualizaron exclusivamente archivos de documentación Markdown).

## 13. Qué NO se tocó
- NO se manipuló IA/generación de modelos.
- NO se integró MercadoPago.
- NO se alteró Supabase Remoto o Migraciones.
- NO se modificó RLS.
- NO se introdujo un nuevo Deploy de Vercel porque el working tree no presentó variaciones de código funcional.

## 14. Validaciones
- **ESLint:** 0 Errors.
- **TypeScript:** 0 Errors.
- **Next.js Build:** Optimización exitosa de rutas estáticas y dinámicas.

## 15. Seguridad
- Secrets impresos: Ninguno. Todo filtrado correctamente.
- Filtros aplicados sobre `AIza`, `sk-`, `postgresql://`, etc arrojan limpio.

## 16. Riesgos pendientes
- Ninguno inminente a nivel de interconexión.

## 17. Próximo paso recomendado
Invitar a un docente real o Tester UX a ejecutar una planificación mensual completa guiada y observar cómo transita naturalmente hacia la generación de su primera evaluación, recolectando feedback directo cualitativo.
