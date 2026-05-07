# PROFEA — Reporte PROMPT 8: Demo mode y onboarding piloto para docentes

**Fecha:** 2026-05-06  
**Rama:** `main`

---

## 1. Objetivo

Implementar un modo demo interactivo con datos de ejemplo para que docentes puedan explorar PROFEA sin registrarse ni crear nada, y un flujo de onboarding para usuarios nuevos que aún no tienen cursos.

---

## 2. Archivos creados

| Archivo | Descripción |
|---------|-------------|
| `src/lib/demo/profea-demo-data.ts` | Datos sintéticos seguros: curso, 4 estudiantes, evaluación, alertas, pendientes, informe, reforzamiento, recurso, revisión pedagógica, documento, KPIs |
| `src/components/demo/demo-banner.tsx` | Banner "Modo demo" con CTA a /signup y /login, descartable |
| `src/components/demo/demo-kpi-cards.tsx` | 5 tarjetas KPI: estudiantes, alertas, pendientes, promedio, informes |
| `src/components/demo/demo-workflow-timeline.tsx` | Línea de tiempo del flujo A→K (9 pasos) con links a módulos reales |
| `src/components/demo/demo-student-insight-card.tsx` | Tarjetas de análisis por estudiante: fortalezas, necesidades, acción |
| `src/components/demo/demo-output-preview.tsx` | Previews de informe, reforzamiento, revisión pedagógica y documento institucional |
| `src/app/app/demo-piloto/page.tsx` | Página `/app/demo-piloto` — server component estático, sin Supabase, sin IA |

---

## 3. Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `src/app/app/page.tsx` | Agrega sección de onboarding para usuarios autenticados sin cursos (checklist + link al demo) |
| `src/app/app/layout.tsx` | Agrega entrada "Demo piloto" con icono PlayCircle en la sección inferior del sidebar |

---

## 4. Datos demo (sintéticos)

Todos los datos son ficticios y seguros:

- **Curso:** 4° Básico B — Lenguaje y Comunicación, Escuela Demo PROFEA
- **Estudiantes:** Martina R., Diego F., Valentina M., Tomás A. (nombres acortados)
- **Evaluación:** Prueba Unidad 2 — Textos Narrativos, promedio 5.1, 75% aprobación
- **Alertas:** bajo rendimiento (Tomás A.) + ausencia reiterada (Diego F.)
- **Pendientes:** llamada a apoderado + preparar actividad de reforzamiento
- **Informe demo:** extracto de informe pedagógico para Diego F.
- **Reforzamiento:** plan 3 sesiones para comprensión lectora de Tomás A.
- **Revisión pedagógica:** score 78/100, riesgo medio, 4 hallazgos
- **Documento institucional:** borrador de informe de progreso semestral

No hay IDs reales, correos, ni datos de personas reales en ningún momento.

---

## 5. Flujo del demo

### `/app/demo-piloto` (página estática)

1. Header con `DemoBanner` (CTA a /signup y /login)
2. Curso de ejemplo (tarjeta descriptiva)
3. KPIs del curso (`DemoKpiCards`)
4. Visión por estudiante (`DemoStudentInsightCard`) — fortalezas, necesidades, acción
5. Ejemplos de documentos IA (`DemoOutputPreview`) — informe, reforzamiento, revisión, documento
6. Flujo completo A→K (`DemoWorkflowTimeline`) — 9 pasos con links a módulos reales
7. CTA final con link a /signup y /login

### Onboarding en dashboard (`/app`)

Se muestra solo cuando: `user` está autenticado Y `coursesCount === 0`.

Contenido:
- Checklist de 3 pasos: crear curso, configurar estilo, generar informe
- Link al demo piloto para explorar sin datos propios

---

## 6. Consideraciones técnicas

- `/app/demo-piloto` es un **Server Component estático** (marcado con `○` en el build). Sin llamadas a Supabase, sin IA, costo de servidor: cero.
- `DemoBanner` es un **Client Component** solo por el botón de "cerrar" (estado local).
- Todos los demás componentes demo son Server Components puros (sin `"use client"`).
- Los links del workflow llevan a módulos reales — el usuario sin sesión verá el banner de autenticación o la versión pública según el módulo.
- No se crean tablas ni migraciones — los datos demo son constantes TypeScript.

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores ni warnings |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 35 rutas compiladas (34 anteriores + /app/demo-piloto) |
| `/app/demo-piloto` en build | ✅ Estática (`○`) — prerendered sin runtime |

---

## 8. Próximo paso recomendado

**PROMPT 9 — Conoce PROFEA: landing pública actualizada con demo embed y captación de piloto.**

O alternativamente: QA manual completo en producción — login real, CRUD, RLS segunda cuenta, verificar demo piloto en Vercel.
