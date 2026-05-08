# PROFEA A+ — Reporte UX navegación agrupada

**Versión:** post-PROMPT 8.1  
**Fecha:** 2026-05-07

---

## 1. Objetivo de PROMPT 8.1

Pulir la navegación agrupada implementada en PROMPT 8, corrigiendo la duplicidad donde `Mis cursos` y `Estudiantes` apuntaban ambos a `/app/cursos`, causando active states incorrectos y confusión de propósito para el docente.

---

## 2. Problema detectado — Duplicidad Mis cursos / Estudiantes

**Estado antes de PROMPT 8.1:**

```
Cursos y estudiantes
├─ Mis cursos  → /app/cursos  ← ambos al mismo href
└─ Estudiantes → /app/cursos  ← mismo href, mismo icono (Users)
```

**Consecuencias:**
- Al estar en `/app/cursos`, ambos ítems se marcaban como activos simultáneamente.
- El docente no entendía la diferencia entre "Mis cursos" y "Estudiantes".
- El icono era idéntico (Users) — sin diferenciación visual.

---

## 3. Solución aplicada

### Ruta `/app/estudiantes` creada

`src/app/app/estudiantes/page.tsx` — Server Component que:

- Consulta `students` join `courses` para el usuario actual.
- Muestra lista global de todos los estudiantes con nombre, curso, nivel y link al perfil.
- Estado vacío con instrucción clara y link a `/app/cursos`.
- Vista previa accesible sin sesión (banner informativo, no redirect).
- RLS de Supabase garantiza que cada usuario solo ve sus propios alumnos.

### Sidebar actualizado

```
Cursos y estudiantes
├─ Mis cursos  → /app/cursos       (icono: Users)
└─ Estudiantes → /app/estudiantes  (icono: GraduationCap)
```

- Hrefs distintos → active states correctos e independientes.
- Iconos distintos → diferenciación visual clara.
- `/app/cursos/*` activa solo "Mis cursos".
- `/app/estudiantes` activa solo "Estudiantes".

---

## 4. Rutas finales y estructura de navegación

| Grupo | Ítem visible | Ruta | Icono |
|-------|-------------|------|-------|
| — | Inicio | `/app` | LayoutDashboard |
| Cursos y estudiantes | Mis cursos | `/app/cursos` | Users |
| Cursos y estudiantes | Estudiantes | `/app/estudiantes` | GraduationCap |
| Evaluaciones | Crear evaluaciones | `/app/evaluaciones` | ClipboardList |
| Evaluaciones | Corregir con IA | `/app/evaluar` | CheckSquare |
| Evaluaciones | Notas y resultados | `/app/evaluaciones` | BarChart2 |
| Evaluaciones | Banco de preguntas | `/app/banco-preguntas` | BookOpenCheck |
| Seguimiento | Alertas | `/app/alertas` | Bell |
| Seguimiento | Tareas pendientes | `/app/pendientes` | ListTodo |
| Seguimiento | Apoyo a estudiantes | `/app/reforzamiento` | HeartHandshake |
| Seguimiento | Resumen semanal | `/app/resumen-semanal` | CalendarCheck |
| Materiales | Recursos pedagógicos | `/app/recursos` | Library |
| Materiales | Documentos escolares | `/app/documentos-institucionales` | FileStack |
| Comunicaciones | Mensajes a apoderados | `/app/comunicaciones` | MessageSquare |
| Comunicaciones | Informes de estudiantes | `/app/informes` | FileText |
| Comunicaciones | Revisor pedagógico | `/app/revision-pedagogica` | ShieldCheck |
| Configuración | Mi estilo de redacción | `/app/estilo` | PenTool |
| Configuración | Plan y facturación | `/app/billing` | CreditCard |
| Administración *(solo admin)* | Piloto docente | `/app/admin/piloto-docente` | FlaskConical |
| Administración *(solo admin)* | Diagnóstico del sistema | `/app/admin/diagnostico` | ServerCog |
| Administración *(solo admin)* | Cuentas piloto | `/app/admin/cuentas-piloto` | UserCog |
| Administración *(solo admin)* | Feedback de docentes | `/app/admin/feedback` | MessageCircleMore |
| Administración *(solo admin)* | Logs y errores | `/app/admin/logs` | FileWarning |
| Administración *(solo admin)* | Migraciones | `/app/admin/migraciones` | Database |
| Administración *(solo admin)* | Checklist deploy | `/app/admin/checklist-deploy` | Rocket |
| Administración *(solo admin)* | Configuración interna | `/app/admin/configuracion` | Settings2 |

---

## 5. Validación de active states

| Ruta activa | Ítem marcado como activo |
|-------------|--------------------------|
| `/app` | Inicio ✅ |
| `/app/cursos` | Mis cursos ✅ |
| `/app/cursos/[id]` | Mis cursos ✅ (startsWith) |
| `/app/estudiantes` | Estudiantes ✅ |
| `/app/evaluaciones` | Crear evaluaciones + Notas y resultados (ambas — misma ruta, por diseño) |
| `/app/evaluar` | Corregir con IA ✅ |
| `/app/banco-preguntas` | Banco de preguntas ✅ |
| `/app/alertas` | Alertas ✅ |
| `/app/admin/*` | Ítem admin correspondiente ✅ |

> **Nota:** "Crear evaluaciones" y "Notas y resultados" comparten `/app/evaluaciones` por diseño — es la misma página con ambas funciones. Esto es intencional y corresponde al spec aprobado.

---

## 6. Validación admin

- `src/app/app/admin/layout.tsx` llama `requireAdmin()` — sin sesión o sin admin → `notFound()`.
- Cada página admin también llama `requireAdmin()` individualmente.
- El sidebar recibe `isAdmin: boolean` desde el Server Component layout — no expone datos al cliente.
- `NEXT_PUBLIC_ADMIN*` — no existe en el proyecto.
- `ADMIN_EMAIL_ALLOWLIST` — solo en `src/lib/admin-access.ts` (server-only), docs, y texto documental en `/app/admin/configuracion/page.tsx` (Server Component protegido, no expone valores).

---

## 7. Validación mobile

- Bottom nav mantiene 5 ítems: Inicio, Cursos, Alertas, Informes, Mensajes.
- No se agregó "Estudiantes" al mobile nav para no saturarlo.
- El docente puede acceder a `/app/estudiantes` desde desktop sidebar o navegando directamente.

---

## 8. Validaciones técnicas ejecutadas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ `/app/estudiantes` presente como `ƒ` (dynamic) |

---

## 9. Riesgos pendientes

| Riesgo | Severidad | Mitigación |
|--------|-----------|-----------|
| Evaluaciones tiene dos ítems apuntando a la misma ruta | Baja | Diseño intencional del spec; la página maneja ambas funciones |
| `/app/estudiantes` no tiene paginación | Baja | Aceptable para piloto con < 100 estudiantes; agregar en v0.2.0 si escala |
| Migración `20260507000000_admin_access.sql` no aplicada en remoto | Media | Aplicar con `npx supabase db push` antes del próximo deploy |
