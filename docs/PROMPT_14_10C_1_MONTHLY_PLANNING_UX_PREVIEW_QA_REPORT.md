# PROMPT 14.10C-1 — QA Preview UX Planificación mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit:** pendiente docs (local, no push)

---

## 1. Objetivo

Desplegar Preview con los cambios de UX de PROMPT 14.10C y verificar las correcciones: navegación, wizard visible, documento base en flujo inicial, campo clases/horas, cards compactas.

---

## 2. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` |
| Commit inicial | `a9fbfbb fix: improve monthly planning UX and creation flow` |
| Working tree | Limpio — `nothing to commit` |
| `.env.local` trackeado | ❌ No |
| `.env` trackeado | ❌ No |
| `supabase/.temp/` trackeado | ❌ No |
| Secretos en tracked files | ❌ Solo `.env.example` y refs documentales — seguros |

---

## 3. Validaciones locales

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings preexistentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 49 páginas generadas |

---

## 4. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-nab7dw8i4-mavi-innovaitions-projects.vercel.app` |
| Inspect | `https://vercel.com/mavi-innovaitions-projects/profeaplus/EmYqCLQrRa4qGGhwzkc1fZSneaiT` |
| Build remoto | ✅ OK |
| `target` | `null` — Preview solamente |
| Production tocada | ❌ No |
| Deploy ID | `dpl_EmYqCLQrRa4qGGhwzkc1fZSneaiT` |

---

## 5. QA navegación

| Check | Resultado | Observación |
|---|---|---|
| Sidebar desktop — grupo "Planificación" | ✅ | `id: "planificacion"`, `title: "Planificación"` en `app-sidebar.tsx` línea 120 |
| Mobile nav — grupo "Planificación" | ✅ | Mismo grupo en `mobile-nav-drawer.tsx` línea 93 |
| Ítem: Planificación mensual | ✅ | href `/app/planificacion-mensual`, icono `CalendarDays` |
| Posición: entre Seguimiento y Materiales | ✅ | Insertado en el array entre ambos grupos |
| No duplicado en otro grupo | ✅ | Solo un grupo planificación |
| Admin no afectado | ✅ | `adminGroup` intacto, condicional `isAdmin` sin cambios |

---

## 6. QA wizard inicial

| Check | Resultado | Observación |
|---|---|---|
| Wizard visible al entrar | ✅ | `<MonthlyPlanWizard>` renderizado directamente en page.tsx línea 56 |
| Sin modal obligatorio | ✅ | No hay `<Dialog>` en la página principal |
| Stepper visual Paso 1/2 | ✅ | Indicadores de pasos con círculos y texto |
| Campo asignatura | ✅ | Requerido, primer campo, `autoFocus` |
| Campo nivel/grado | ✅ | Opcional |
| Selector de curso | ✅ | Visible solo si `courses.length > 0` |
| Caja contexto de curso | ✅ | Aparece si courseId seleccionado, carga async |
| Mes de planificación | ✅ | `type="month"`, requerido |
| Toggle 4/5 semanas | ✅ | Botones de selección |
| Campo clases/horas | ✅ | `type="number"` min=1 max=20, ancho `w-32`, sin slider, texto de ayuda |
| Objetivo general breve | ✅ | Con advertencia ámbar si > 400 chars |
| Copy guía objetivo | ✅ | "Escribe una frase breve. El temario completo va en Documento base." |
| Advertencia objetivo largo | ✅ | Mensaje ámbar con `AlertCircle` si entre 400–1500 chars |
| Estilo de trabajo | ✅ | Campo texto opcional |
| Enfoque inclusivo | ✅ | Checkbox con descripción |
| Modo IA (Ahorro/Estándar/Completo) | ✅ | Toggle 3 botones |
| Botón "Siguiente" valida Paso 1 | ✅ | Llama `validateStep1()` antes de avanzar |

---

## 7. QA documento base

| Check | Resultado | Observación |
|---|---|---|
| Paso 2 visible tras Siguiente | ✅ | `{step === 2 && ...}` con campos de documento |
| Caja informativa sobre uso | ✅ | Explica que el docente valida el contenido |
| Campo nombre del documento | ✅ | Requerido solo si hay contenido |
| Selector tipo de documento | ✅ | 6 opciones: OA/Currículum, Temario, Pauta UTP, etc. |
| Textarea contenido | ✅ | 8 filas, `resize-y`, placeholder descriptivo |
| Contador caracteres | ✅ | `0/8.000`, rojo si excede límite |
| Mensaje "puede omitirse" | ✅ | Visible cuando no hay texto pegado |
| Botón "Atrás" | ✅ | Vuelve al paso 1, limpia error |
| Botón "Crear planificación" | ✅ | Llama `createMonthlyPlanWithDocument` |
| Loading state | ✅ | "Creando…" con spinner |

---

## 8. QA creación / detalle / semanas

| Check | Resultado | Observación |
|---|---|---|
| Redirección a `/app/planificacion-mensual/[id]` | ✅ | `router.push` en línea 177 del wizard |
| Documento guardado junto al plan | ✅ | `createMonthlyPlanWithDocument` inserta doc en misma operación |
| Transacción compensatoria si falla doc | ✅ | `DELETE monthly_plans` si falla insert del documento |
| Cards del listado sin textos gigantes | ✅ | Objetivo con `line-clamp-2` |
| Empty state con enlace al wizard | ✅ | Ancla `#monthly-plan-wizard` con icono `ArrowUp` |
| Detalle: secciones separadas | ✅ | Documento base, mapa semanal por cards (desde PROMPT 14.6+) |
| Semanas separadas en cards | ✅ | `MonthlyPlanWeekCard` por semana (PROMPT 14.6+) |
| Aprobar/editar por semana | ✅ | Funcionalidad intacta |
| IA análisis documento | ⚠️ | Depende de créditos en la cuenta de STAGING — no verificable sin sesión activa |

---

## 9. Hallazgos

### ✅ Funcionando correctamente (por análisis de código)
1. Navegación sidebar y mobile con grupo "Planificación" entre Seguimiento y Materiales.
2. Wizard visible al entrar — sin modal obligatorio.
3. Documento base en Paso 2 del wizard con todos los campos solicitados.
4. Campo clases/horas: `type="number"`, sin slider, ancho reducido.
5. Objetivo general: advertencia ámbar >400 chars, copia guía clara.
6. Redirección automática a detalle tras crear.
7. Empty state del listado con ancla al wizard.
8. Cards con `line-clamp-2` en objetivo.

### ⚠️ Pendiente verificación manual
1. **Contexto de curso en UI:** Verificar que la caja de contexto aparece correctamente cuando se selecciona un curso en STAGING con estudiantes/alertas.
2. **IA semanas:** Requiere cuenta con créditos en STAGING para probar `analyzeMonthlyPlanDocument`.
3. **Animación scroll:** El `scrollIntoView` del botón "Nueva planificación" requiere probar en browser real.
4. **Responsive mobile:** El wizard en pantallas pequeñas requiere verificación visual real.

---

## 10. Seguridad

| Check | Resultado |
|---|---|
| Supabase producción tocado | ❌ No |
| Vercel Production tocado | ❌ No — `target: null` |
| Migraciones remotas ejecutadas | ❌ No |
| Secrets expuestos | ❌ No |
| Push realizado | ❌ No |

---

## 11. Producción

- Producción Supabase (`pajhtlpltxbaobkuxajm`) — **no tocada**.
- Deploy Vercel fue Preview (`target: null`) — **no promueve a producción**.
- Producción actual sigue en el estado previo al PROMPT 14.10C.

---

## 12. Próximo paso recomendado

**Verificación manual en Preview** con cuenta de STAGING autenticada, probando:
1. Crear planificación con curso + documento base → verificar redirección y datos guardados.
2. Probar análisis IA si hay créditos → verificar semanas separadas por cards.
3. Si QA manual pasa: hacer `npx vercel --prod` para promover a producción.

Luego: **PROMPT 14.10D** — Integrar contexto del curso en el prompt IA de `analyzeMonthlyPlanDocument`.
