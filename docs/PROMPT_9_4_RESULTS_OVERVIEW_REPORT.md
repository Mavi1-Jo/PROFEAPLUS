# PROFEA A+ — PROMPT 9.4 Notas y resultados

**Fecha:** 2026-05-08

---

## 1. Objetivo

Convertir "Notas y resultados" en una página propia y funcional (`/app/evaluaciones/resultados`), eliminando la ambigüedad donde apuntaba a la misma ruta que "Crear evaluaciones".

---

## 2. Auditoría previa

| Elemento | Resultado |
|---|---|
| Ruta previa de "Notas y resultados" | `/app/evaluaciones` — igual que "Crear evaluaciones" |
| Active states afectados | Ambos ítems se marcaban activos simultáneamente |
| Ruta dedicada `/app/evaluaciones/resultados` | No existía |
| `getEvaluations()` | Retornaba counts de attendance/submission pero no grading_status ni average |
| `getEvaluationGradebook()` | Por evaluación específica, no vista global |
| `gradebook_entries.grade_numeric` | Disponible para calcular promedios |
| `evaluation_students.grading_status` | `not_started`, `in_review`, `needs_teacher_approval`, `graded` |

---

## 3. Decisión UX

```
Evaluaciones
├─ Crear evaluaciones  → /app/evaluaciones        (exact: true)
├─ Corregir con IA     → /app/evaluar
├─ Notas y resultados  → /app/evaluaciones/resultados  ← NUEVA
└─ Banco de preguntas  → /app/banco-preguntas
```

"Crear evaluaciones" usa `exact: true` para que `/app/evaluaciones/resultados` no active ese ítem en el sidebar. Con esta decisión:

| URL | Ítem activo en sidebar |
|-----|----------------------|
| `/app/evaluaciones` | Crear evaluaciones ✅ |
| `/app/evaluaciones/resultados` | Notas y resultados ✅ |
| `/app/evaluaciones/[id]` | Ninguno (aceptable — es una sub-vista de corrección) |

---

## 4. Datos reales implementados

### `getEvaluationResultsOverview()` — nuevo en `src/app/actions/gradebook.ts`

Retorna lista de evaluaciones del usuario con:

| Métrica | Fuente | Cálculo |
|---------|--------|---------|
| `total_students` | `evaluation_students` | COUNT roster |
| `present_students` | `evaluation_students.attendance_status = 'present'` | filter |
| `absent_students` | `attendance_status = 'absent'` | filter |
| `submitted_count` | `submission_status = 'submitted'` | filter |
| `pending_submission_count` | `submission_status = 'pending'` (excluye ausentes/eximidos) | filter |
| `graded_count` | `grading_status = 'graded'` | filter |
| `pending_grading_count` | `grading_status != 'graded'` (excluye ausentes/eximidos) | filter |
| `average_grade` | `gradebook_entries.grade_numeric` (no nulo) | avg en TypeScript |

Orden: por `created_at DESC`.  
Retorna `[]` si no hay usuario autenticado.

---

## 5. Página nueva

### `src/app/app/evaluaciones/resultados/page.tsx`

**Server Component.**

**Para usuario autenticado con evaluaciones:**
- 4 tarjetas resumen: Evaluaciones totales / Por corregir / Entregas pendientes / Ausencias
- Lista de evaluaciones con:
  - Título + Curso + Tipo + Fecha
  - Badge de promedio (si existe)
  - Badge de estado (Borrador / Corrigiendo / Cerrada etc.)
  - Contador de corregidos (X/Y) con color semántico
  - Entregas pendientes (si > 0)
  - Ausentes (si > 0)
  - Link "Ver gradebook →" a `/app/evaluaciones/[id]`
- Color de card: verde si todo corregido, ámbar si muchos pendientes

**Para usuario autenticado sin evaluaciones:**
- Estado vacío claro con ícono y link "Crear evaluación" → `/app/evaluaciones`

**Para usuario no autenticado:**
- Banner demo + lista vacía

---

## 6. Navegación

| Archivo | Cambio |
|---------|--------|
| `src/components/app-sidebar.tsx` | "Notas y resultados" href: `/app/evaluaciones` → `/app/evaluaciones/resultados` |
| `src/components/app-sidebar.tsx` | "Crear evaluaciones" agregó `exact: true` para evitar colisión de active state |
| `src/app/app/evaluaciones/page.tsx` | H1: "Evaluaciones Grupales" → "Crear evaluaciones" con subtexto actualizado |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas — `/app/evaluaciones/resultados` como `ƒ` (dynamic) |

---

## 8. Seguridad

| Check | Resultado |
|-------|---------|
| `.env.local` trackeado | ❌ No ✅ |
| `supabase/.temp/` trackeado | ❌ No ✅ |
| Secretos hardcodeados | ❌ No ✅ |
| Migraciones nuevas | ❌ No requeridas ✅ |
| Datos cruzados entre usuarios | ❌ RLS + `.eq("user_id", user.id)` en todas las queries ✅ |
| Push | ❌ No realizado ✅ |

---

## 9. Commit

Ver hash en `git log --oneline`.

---

## 10. Próximo paso recomendado

**PROMPT 9.3** — Completar módulos admin con datos reales del piloto (piloto-docente, diagnóstico, feedback), o  
**PROMPT 9.5** — Pulido final de UX docente antes de la demo.
