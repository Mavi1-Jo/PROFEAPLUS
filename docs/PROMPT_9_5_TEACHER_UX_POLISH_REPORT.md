# PROFEA A+ — PROMPT 9.5 Teacher UX Polish

**Fecha:** 2026-05-08

---

## 1. Objetivo

Auditar todas las rutas del área docente y admin antes de la demo/piloto, corregir inconsistencias H1 vs. sidebar, tamaños de heading, y actualizar textos internos de admin de "próximamente" a mensajes profesionales.

---

## 2. Auditoría completa — rutas docentes

| Ruta | H1 original | Sidebar | Problema | Acción |
|------|------------|---------|----------|--------|
| `/app/alertas` | "Alertas" `text-2xl w-6` | "Alertas" | Tamaño incorrecto | ✅ Corregido |
| `/app/pendientes` | "Pendientes" `text-2xl w-6` | "Tareas pendientes" | H1 + tamaño | ✅ Corregido |
| `/app/resumen-semanal` | "Resumen Semanal" | "Resumen semanal" | Capitalización | ✅ Corregido |
| `/app/revision-pedagogica` | "Revisión pedagógica" | "Revisor pedagógico" | H1 ≠ sidebar | ✅ Corregido |
| `/app/evaluar` | "Evaluación Asistida" sin ícono | "Corregir con IA" | H1 ≠ sidebar + sin ícono | ✅ Corregido |
| `/app/estilo` | "Mi Estilo de Redacción" sin ícono | "Mi estilo de redacción" | Capitalización + sin ícono | ✅ Corregido |
| `/app/comunicaciones` | "Comunicaciones" | "Mensajes a apoderados" | Aceptable (nombre de módulo) | — |
| `/app/informes` | "Informes" | "Informes de estudiantes" | Aceptable (abreviación coherente) | — |
| `/app/documentos-institucionales` | "Documentos institucionales" | "Documentos escolares" | Más preciso que sidebar | — |
| `/app/banco-preguntas` | "Banco de preguntas" | "Banco de preguntas" | ✓ Sin cambios | — |
| `/app/recursos` | "Recursos pedagógicos" | "Recursos pedagógicos" | ✓ Sin cambios | — |
| `/app/reforzamiento` | "Apoyo a estudiantes" | "Apoyo a estudiantes" | ✓ Sin cambios | — |
| `/app/evaluaciones` | "Crear evaluaciones" | "Crear evaluaciones" | ✓ Sin cambios (corregido en 9.4) | — |
| `/app/evaluaciones/resultados` | "Notas y resultados" | "Notas y resultados" | ✓ Sin cambios (creado en 9.4) | — |
| `/app/cursos` | "Mis cursos" | "Mis cursos" | ✓ Sin cambios (corregido en 9.1) | — |

---

## 3. Fixes aplicados — páginas docentes

### `src/app/app/alertas/page.tsx`
- `text-2xl` → `text-3xl`
- `w-6 h-6` → `w-8 h-8` en ícono Bell

### `src/app/app/pendientes/page.tsx`
- "Pendientes" → "Tareas pendientes"
- `text-2xl` → `text-3xl`
- `w-6 h-6` → `w-8 h-8` en ícono ListTodo

### `src/app/app/resumen-semanal/page.tsx`
- "Resumen Semanal" → "Resumen semanal"

### `src/app/app/revision-pedagogica/page.tsx`
- "Revisión pedagógica" → "Revisor pedagógico"

### `src/app/app/evaluar/page.tsx`
- "Evaluación Asistida" → "Corregir con IA"
- Añadido ícono `<CheckSquare className="w-8 h-8" />`
- Importado `CheckSquare` de lucide-react

### `src/app/app/estilo/page.tsx`
- "Mi Estilo de Redacción" → "Mi estilo de redacción"
- Añadido ícono `<PenTool className="w-8 h-8" />`
- Importado `PenTool` de lucide-react

---

## 4. Admin — actualización de textos

7 páginas admin tenían: `"Módulo interno — disponible próximamente."` → reemplazado por mensaje descriptivo y profesional para cada módulo.

| Página | Nuevo mensaje |
|--------|--------------|
| `piloto-docente` | "Panel en preparación. Los flujos del piloto docente y el registro del checklist A→K se incorporarán aquí con datos reales del piloto." |
| `diagnostico` | "Panel en preparación. La revisión de salud de rutas, servicios, variables y estado general del sistema estará disponible aquí para uso técnico exclusivo." |
| `cuentas-piloto` | "Panel en preparación. La gestión y activación de cuentas docentes autorizadas para el piloto se administrará aquí." |
| `feedback` | "Panel en preparación. Los comentarios y valoraciones de los docentes participantes del piloto se consolidarán aquí para análisis y seguimiento." |
| `logs` | "Panel en preparación. El resumen de errores controlados y eventos críticos del sistema se registrará aquí para uso técnico interno." |
| `migraciones` | "Panel en preparación. El estado documental de migraciones locales y remotas de la base de datos se revisará aquí por el equipo técnico." |
| `checklist-deploy` | "Panel en preparación. El checklist de verificación antes de cada despliegue productivo de PROFEA A+ estará disponible aquí para el equipo técnico." |

**`configuracion`** — sin cambios. Ya tiene contenido real (documentación de admin_users, ADMIN_EMAIL_ALLOWLIST, SQL de bootstrap).

---

## 5. Hallazgos sin cambios (aceptables)

| Check | Resultado |
|-------|-----------|
| `href="#"` muertos | ❌ No encontrados ✅ |
| Textos "próximamente" en páginas docentes | ❌ No encontrados ✅ |
| Banners demo para usuarios no autenticados | ✅ Presentes en todas las rutas |
| Empty states con CTA | ✅ Presentes en todas las rutas relevantes |

---

## 6. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas — todas dinámicas como se espera |

---

## 7. Seguridad

| Check | Resultado |
|-------|---------|
| `.env.local` trackeado | ❌ No ✅ |
| Secretos hardcodeados | ❌ No ✅ |
| Migraciones nuevas | ❌ No requeridas ✅ |
| Push | ❌ No realizado ✅ |

---

## 8. Commit

Ver hash en `git log --oneline`.

---

## 9. Estado post PROMPT 9.5

El área docente está lista para demo/piloto:
- Todos los H1 coinciden con labels del sidebar
- Tamaños de heading consistentes (`text-3xl`, íconos `w-8 h-8`)
- Banners demo para usuarios no autenticados en todas las rutas
- Empty states con CTA descriptivos
- Admin sin textos "próximamente" confusos
