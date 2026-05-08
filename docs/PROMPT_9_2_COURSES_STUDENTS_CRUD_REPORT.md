# PROFEA A+ — PROMPT 9.2 Cursos y estudiantes CRUD

**Fecha:** 2026-05-08  
**Commit:** ver sección 9

---

## 1. Objetivo

Completar la gestión funcional del módulo "Cursos y estudiantes":
- Editar cursos
- Eliminar cursos de forma segura (bloqueando si hay dependencias)
- Editar estudiantes
- Eliminar estudiantes de forma segura (bloqueando si hay dependencias)
- Mejorar `/app/estudiantes` con acciones inline

---

## 2. Auditoría previa

### Schema

| Tabla | status/archived_at | Decisión |
|-------|-------------------|---------|
| `courses` | No existe | Caso B: delete seguro con check de dependencias |
| `students` | No existe | Caso B: delete seguro con check de dependencias |

`students.last_name` era `NOT NULL` en init pero `20260428000000_pseudonymize_students.sql` lo hizo nullable. La UI ya lo trataba como opcional.

### FKs relevantes (ON DELETE CASCADE hacia cursos)

| Tabla dependiente | FK | Comportamiento |
|---|---|---|
| `students` | `course_id` | CASCADE → alumnos eliminados |
| `evaluations` | `course_id` | CASCADE → evaluaciones eliminadas |
| `evaluation_students` | `course_id` | CASCADE |
| `documents` | `course_id` | CASCADE → informes eliminados |
| `alerts` | `course_id` | CASCADE |
| `teacher_tasks` | `course_id` | CASCADE |

### FKs relevantes (ON DELETE CASCADE hacia estudiantes)

| Tabla dependiente | FK | Comportamiento |
|---|---|---|
| `evaluation_students` | `student_id` | CASCADE → datos de evaluación eliminados |
| `documents` | `student_id` | CASCADE → informes eliminados |
| `alerts` | `student_id` | CASCADE |
| `teacher_tasks` | `student_id` | CASCADE |
| `institutional_documents` | `student_id` | SET NULL (seguro) |

### Estado inicial de acciones

| Acción | Estado | Problema |
|--------|--------|---------|
| `deleteCourse(id)` | Existía | Sin owner check, sin check de dependencias |
| `deleteStudent(courseId, studentId)` | Existía | Sin owner check, sin check de dependencias |
| `updateCourse` | No existía | — |
| `updateStudent` | No existía | — |

---

## 3. Decisión de eliminación segura

### Cursos — bloqueado si:
- `students.count > 0` (alumnos cascade-eliminados)
- `evaluations.count > 0` (evaluaciones cascade-eliminadas)
- `documents.count > 0` (informes cascade-eliminados)

### Estudiantes — bloqueado si:
- `evaluation_students.count > 0` (datos de calificación cascade-eliminados)
- `documents.count > 0` (informes cascade-eliminados)

Alerts y teacher_tasks derivan de evaluaciones y no bloquean por sí solos.

**Mensaje al usuario:** `"Este [curso/estudiante] tiene [N] [alumnos/evaluaciones/informes]. Por seguridad, no se puede eliminar desde aquí."`

---

## 4. Server actions implementadas

### `src/app/actions/courses.ts`

| Función | Estado | Detalle |
|---------|--------|---------|
| `getCourses()` | Sin cambios | RLS filtra por usuario |
| `createCourse(formData)` | Sin cambios | Mantiene owner insert |
| `updateCourse(courseId, formData)` | **NUEVO** | `.eq("user_id", user.id)`, revalida `/app/cursos`, `/app/cursos/[id]`, `/app` |
| `getCourseDeletionImpact(courseId)` | **NUEVO** | Devuelve conteos + `canDelete` + `reason` |
| `deleteCourse(courseId)` | **REESCRITO** | Owner check + impact check + `.eq("user_id", user.id)` en DELETE |

### `src/app/actions/students.ts`

| Función | Estado | Detalle |
|---------|--------|---------|
| `getStudentsByCourse(courseId)` | Sin cambios | RLS filtra |
| `createStudent(courseId, formData)` | Sin cambios | |
| `updateStudent(studentId, formData)` | **NUEVO** | Fetches courseId first, doble owner check, revalida paths |
| `getStudentDeletionImpact(studentId)` | **NUEVO** | Devuelve conteos + `canDelete` + `reason` |
| `deleteStudent(studentId)` | **REESCRITO** | Signature simplificada, owner check, impact check |

---

## 5. Componentes UI creados

| Componente | Tipo | Propósito |
|-----------|------|---------|
| `src/components/courses/edit-course-modal.tsx` | Client | Dialog con form precargado, toast, router.refresh() |
| `src/components/courses/delete-course-button.tsx` | Client | Confirm nativo, toast con error descriptivo si dependencias |
| `src/components/courses/edit-student-modal.tsx` | Client | Dialog con form precargado, acepta `triggerClassName` |
| `src/components/courses/delete-student-button.tsx` | Client | Confirm nativo, bloquea con toast si dependencias |

---

## 6. Páginas modificadas

| Ruta | Cambio |
|------|--------|
| `/app/cursos` | Tarjetas reestructuradas: título/link + botones Editar/Eliminar en header. Link "Ver Alumnos" independiente en footer de card |
| `/app/cursos/[id]` | Columna "Acciones" incluye Editar + Eliminar + Ver Perfil por fila |
| `/app/estudiantes` | Fila de estudiante incluye Editar + Eliminar + Ver perfil. Estado vacío mejorado |
| `/app/cursos/[id]/alumno/[studentId]` | Header incluye Editar + Eliminar junto al nombre del alumno |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 44 páginas, todas dinámicas OK |

---

## 8. Seguridad

| Check | Resultado |
|-------|---------|
| `.env.local` trackeado | ❌ No trackeado ✅ |
| `supabase/.temp/` trackeado | ❌ No trackeado ✅ |
| Secretos hardcodeados | ❌ No hay ✅ |
| Owner check en UPDATE | ✅ `.eq("user_id", user.id)` en todas las acciones |
| Owner check en DELETE | ✅ `.eq("user_id", user.id)` + impact check previo |
| Mensajes de error a usuario | ✅ Sin SQL crudo — mensajes en español neutros |
| Migraciones nuevas | ❌ No requeridas — schema existente fue suficiente |
| Push realizado | ❌ No |

---

## 9. Commit

Ver hash en historial `git log --oneline`.

---

## 10. Próximo paso recomendado

**PROMPT 9.3** — Completar módulos admin (piloto-docente, diagnóstico, feedback real) o  
**PROMPT 9.4** — Diferenciar destino de "Notas y resultados" en navegación (anchor/tab en evaluaciones).
