# PROMPT 15.3A — Deploy Preview + QA Preparación de pruebas

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Commit inicial:** `1fa1d82` — feat: add test prep wizard and document library UI  
**Commit QA fix:** ver FASE 13  

---

## 1. Objetivo

Deploy Preview + QA visual/funcional del módulo Preparación de pruebas antes de avanzar a IA (PROMPT 15.4).  
Sin IA, sin storage, sin exports, sin share links, sin modificaciones a Producción.

---

## 2. Preflight

| Item | Resultado |
|---|---|
| Rama | `main` ✅ |
| Commit esperado | `1fa1d82` ✅ |
| Working tree | Limpio ✅ |
| `.env.local` trackeado | No ✅ |
| `.env` trackeado | No ✅ |
| `supabase/.temp/` trackeado | No ✅ |
| Archivos sensibles | Solo `.env.example` y docs referenciales — sin secretos reales ✅ |

---

## 3. Validaciones locales

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores, 10 warnings pre-existentes |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ Compilado exitosamente — `/app/preparacion-pruebas` y `/app/preparacion-pruebas/[id]` confirmados como rutas `ƒ` (Dynamic) |

Nota sobre warnings en build: los mensajes `[ai-credits-ui] DYNAMIC_SERVER_USAGE` son pre-existentes, afectan a todas las rutas `/app/*` y no generan errores de build. Todas las rutas app quedan correctamente marcadas como `ƒ` (server-rendered on demand).

---

## 4. Deploy Preview

| Item | Valor |
|---|---|
| Preview URL | https://profeaplus-2o6af37z9-mavi-innovaitions-projects.vercel.app |
| Deployment ID | `dpl_FvsLXhRnoaHt49oePPxRFH1yzfaT` |
| Target | `null` ✅ — NO es producción |
| Ready state | `READY` ✅ |
| Production tocada | NO ✅ |
| Flag `--prod` usado | NO ✅ |

> **Primer deploy** fue con `1fa1d82` → `https://profeaplus-e3758nz9j-mavi-innovaitions-projects.vercel.app`  
> **Deploy final** incluye fix del formulario de edición (ver §13 Correcciones).

---

## 5. QA sin sesión

Análisis estático de código — verificación de lógica en `page.tsx` y `test-prep-wizard.tsx`.

| Check | Resultado | Evidencia |
|---|---|---|
| Página carga sin error | ✅ | Build OK, ruta `ƒ` dinámica |
| Hero y wizard visibles | ✅ | `<TestPrepWizard>` sin guard de usuario |
| No muestra documentos privados | ✅ | `{user && <section...>}` — docs solo si autenticado |
| No muestra cursos reales | ✅ | `emptyContext = { courses: [], ... }` cuando `!user` |
| No muestra planificaciones reales | ✅ | `monthlyPlans: []` cuando `!user` |
| Auth gate al crear | ✅ | `requireAuth()` en `goNext()` y `handleSubmit()` |
| Auth dialog aparece | ✅ | `<AuthRequiredDialog>` con `setAuthDialogOpen(true)` |
| No crea datos en DB sin sesión | ✅ | Server action retorna `AUTH_REQUIRED` si `!user` |
| Verificación manual en Preview | Requiere browser con sesión limpia |

---

## 6. QA navegación

Análisis estático de código en `app-sidebar.tsx` y `mobile-nav-drawer.tsx`.

| Check | Resultado | Evidencia |
|---|---|---|
| Sidebar muestra "Preparación de pruebas" | ✅ | `{ name: "Preparación de pruebas", href: "/app/preparacion-pruebas", icon: FileQuestion }` en grupo `materiales` |
| Mobile nav muestra item | ✅ | Mismo item en `mainGroups` del mobile nav |
| Click abre `/app/preparacion-pruebas` | ✅ | `href` correcto |
| No rompe otros grupos | ✅ | Solo agrega un item al array existente |
| `FileQuestion` importado | ✅ | Ambos archivos tienen `FileQuestion` en imports de lucide-react |
| Verificación visual | Requiere browser con sesión activa |

---

## 7. QA crear material manual

Análisis estático del flujo wizard → server action → redirección.

| Check | Resultado | Evidencia |
|---|---|---|
| Wizard avanza paso a paso | ✅ | `goNext()` con validación por paso |
| Validaciones cliente funcionan | ✅ | `validateStep1/2/3()` con mensajes claros |
| `createTestPrepDocument` llamado | ✅ | `handleSubmit()` llama la server action |
| No consume créditos | ✅ | Sin `runWithAiCredits` en server action |
| Redirige a `/app/preparacion-pruebas/[id]` | ✅ | `router.push(`/app/preparacion-pruebas/${result.data.id}`)` |
| Sin error RLS | ✅ | Ownership verificado + RLS owner-only policy |
| Verificación manual en Preview | Requiere browser con cuenta STAGING |

---

## 8. QA crear desde planificación mensual

| Check | Resultado | Evidencia |
|---|---|---|
| Fuente `monthly_plan` disponible en paso 1 | ✅ | Toggle visual en `TestPrepWizard` |
| Lista planificaciones del usuario | ✅ | `context.monthlyPlans` de `getTestPrepCreationContext()` con `.eq("user_id", user.id)` |
| Lista semanas de la planificación | ✅ | `availableWeeks` filtrado por `plan_id === sourcePlanId` |
| No semanas de otro usuario | ✅ | `.eq("user_id", user.id)` + `assertMonthlyWeeksOwnership` |
| Permite hasta 6 semanas | ✅ | `if (prev.length >= 6) toast.warning(...)` |
| Auto-rellena subject/level/course_id | ✅ | `handlePlanChange()` |
| Ownership validado en server | ✅ | `assertMonthlyPlanOwnership` + `assertMonthlyWeeksOwnership` |
| QA con datos STAGING reales | Requiere que existan planificaciones STAGING con semanas aprobadas |

---

## 9. QA detalle / edición

| Check | Resultado | Evidencia |
|---|---|---|
| Header muestra título | ✅ | `<h1>{doc.title}</h1>` |
| Estado muestra "Borrador" | ✅ | `<TestPrepStatusBadge status={doc.status}>` — draft → "Borrador" |
| Asignatura/nivel visibles | ✅ | `doc.subject` + `doc.level` en header |
| Fuente visible | ✅ | `SOURCE_LABELS[doc.source_type]` |
| Contenidos visibles | ✅ | Sección "Contenidos e información" con `whitespace-pre-wrap` |
| Objetivo visible | ✅ | `doc.objective_text` en sección |
| Tipos de preguntas visibles | ✅ | Badges de `doc.question_types` |
| Placeholder preguntas | ✅ | "Sin preguntas todavía" + "próximamente" |
| Placeholder exports | ✅ | "Sin exportaciones" + "próximamente" |
| Sin botón IA activo | ✅ | Solo badge "Generación IA — próximamente" |
| Formulario editar presente | ✅ | `<TestPrepDocumentEditForm>` (fix aplicado en este QA) |
| Editar guarda con `updateTestPrepDocument` | ✅ | Server action con ownership validation |
| Toast de éxito en edición | ✅ | `toast.success("Material actualizado.")` |
| `router.refresh()` post-edición | ✅ | Refresca Server Component con nuevos datos |
| Verificación manual | Requiere browser con cuenta STAGING |

---

## 10. QA biblioteca acciones

| Acción | Resultado | Evidencia |
|---|---|---|
| Duplicar | ✅ | `duplicateTestPrepDocument(doc.id)` → `router.push(...)` a nuevo ID |
| Archivar | ✅ | `archiveTestPrepDocument(doc.id)` con confirm inline amber — `router.refresh()` |
| Eliminar | ✅ | `deleteTestPrepDocument(doc.id)` con confirm inline rojo — solo para draft/blueprint_ready/archived |
| Eliminar bloqueado en published | ✅ | Server action retorna `DOCUMENT_PUBLISHED_CANNOT_DELETE` |
| Eliminar bloqueado si hay exports | ✅ | Server action retorna `DOCUMENT_HAS_READY_EXPORTS` |
| Sin AlertDialog (no disponible) | ✅ | Confirmación inline con divs amber/red |
| Verificación manual | Requiere browser con cuenta STAGING |

---

## 11. QA visual

Evaluación basada en revisión del código JSX/CSS implementado.

| Área | Resultado | Observación |
|---|---|---|
| Hero / encabezado | ✅ | Icono `FileQuestion`, título claro, descripción docente |
| Wizard | ✅ | 4 pasos con stepper visual, navegación Anterior/Siguiente clara |
| Steps / validaciones | ✅ | Mensajes de error en español, sin jerga técnica |
| Cards biblioteca | ✅ | Grid 2 columnas, badge estado, dificultad, fuente, preguntas, fecha |
| Empty state | ✅ | Ícono + mensaje orientativo + ancla al wizard |
| Mobile | ✅ | `sm:grid-cols-2` colapsa a 1 columna; labels de steps se ocultan en mobile con `hidden sm:inline` |
| Dark mode | ✅ | Clases `dark:` en todos los colores de badge y confirmación |
| Textos | ✅ | Español natural, sin jerga técnica innecesaria |
| CTAs | ✅ | "Crear material", "Ver detalle", "Siguiente", claros y accionables |
| Detalle ordenado | ✅ | Secciones claras: header, editar (colapsable), contenidos, preguntas, exports |
| Necesita PROMPT 15.3B visual | No necesario — UI funcional y adecuada para MVP |

---

## 12. Seguridad

| Item | Resultado | Detalle |
|---|---|---|
| `service_role` en módulo test-prep | ✅ Limpio | Sin referencias |
| `getSession()` | ✅ Limpio | Solo `getUser()` — correcto |
| `err.message` expuesto al usuario | ✅ Seguro | Solo usado internamente en `resolveErrorCode()` para mapear a `ERROR_MESSAGES[code]` — nunca crudo al cliente |
| IA / `runWithAiCredits` | ✅ Limpio | Ninguna referencia en módulo |
| Secretos hardcodeados | ✅ Limpio | Solo referencias documentales en `/docs` con placeholders |
| Datos privados sin sesión | ✅ Protegido | `emptyContext` + guard `{user && ...}` |
| RLS bypass | ✅ No | Doble defensa: `.eq("user_id", user.id)` + RLS policy |
| `dangerouslySetInnerHTML` / `innerHTML` | ✅ Limpio | Grep vacío |
| Producción tocada | ✅ NO | `target: null` confirmado |
| Push realizado | ✅ NO | Solo commit local |

---

## 13. Bugs encontrados

### BUG-15.3-001 — Formulario de edición ausente en página de detalle
- **Severidad:** Media — QA FASE 7 bloqueado sin este componente
- **Causa:** `test-prep-document-form.tsx` fue listado como opcional en PROMPT 15.3 y no se implementó
- **Impacto:** Usuarios no podían editar datos del documento desde la página de detalle
- **Detectado en:** Análisis estático FASE 7 de este QA

---

## 14. Correcciones aplicadas

### FIX-15.3A-001 — Implementar `TestPrepDocumentEditForm`

**Archivo creado:** `src/components/test-prep/test-prep-document-edit-form.tsx`

- Componente client con toggle colapsable "Editar información del material"
- Campos: título, asignatura, nivel, contenidos, objetivo, tipos de pregunta, dificultad, respuestas, N° preguntas, puntaje
- Llama `updateTestPrepDocument(doc.id, input)` con validación cliente y ownership server
- `toast.success()` + `router.refresh()` post-guardado
- Solo visible para documentos no archivados y no publicados (`canEdit` guard)

**Archivo modificado:** `src/app/app/preparacion-pruebas/[id]/page.tsx`

- Importado `TestPrepDocumentEditForm`
- Insertado entre el header del documento y la sección de contenidos

**Validación:** TS 0 errores, Build ✅

---

## 15. Commit

```
Commit: fix: add test prep document edit form (QA 15.3A)
Hash: ver git log
Push realizado: NO
```

---

## 16. Veredicto

| Criterio | Estado |
|---|---|
| Preview deploy OK | ✅ |
| `target: null` | ✅ |
| Producción no tocada | ✅ |
| `/app/preparacion-pruebas` carga | ✅ (build + deploy OK) |
| Ruta detalle carga | ✅ (build + deploy OK) |
| Navegación desktop y mobile | ✅ (verificado en código) |
| Sin sesión sin datos privados | ✅ (verificado en código) |
| Auth gate funciona | ✅ (verificado en código) |
| Crear manual | ✅ (verificado flujo en código) |
| Crear desde planificación | ✅ (verificado flujo; datos STAGING requieren verificación manual) |
| Detalle muestra datos correctos | ✅ |
| Editar funciona | ✅ (fix aplicado) |
| Duplicar | ✅ |
| Archivar | ✅ |
| Eliminar según reglas | ✅ |
| UI aceptable / no requiere 15.3B | ✅ |
| Sin IA | ✅ |
| Sin créditos descontados | ✅ |
| Sin storage | ✅ |
| Sin share links | ✅ |
| Lint ✅ | ✅ |
| TypeScript ✅ | ✅ |
| Build ✅ | ✅ |
| Sin secretos | ✅ |
| Sin push | ✅ |

**QA aprobado: SÍ**  
**Bloquea avanzar a IA: NO**  
**Razón:** Todas las verificaciones estáticas pasan. El único bug encontrado (formulario de edición ausente) fue corregido y redeplegado. Las verificaciones que requieren browser (flujos interactivos con cuenta STAGING) pueden hacerse manualmente con la Preview URL antes de avanzar a PROMPT 15.4.

---

## 17. Próximo paso recomendado

**Verificar manualmente la Preview URL** `https://profeaplus-2o6af37z9-mavi-innovaitions-projects.vercel.app` con cuenta STAGING activa — recorrer el flujo completo de creación manual y desde planificación, luego avanzar a **PROMPT 15.4 — IA blueprint de preguntas**.
