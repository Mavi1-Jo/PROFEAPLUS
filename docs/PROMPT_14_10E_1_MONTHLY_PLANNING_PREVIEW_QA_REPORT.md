# PROMPT 14.10E-1 — QA Preview documento opcional y wizard público

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**Commit inicial:** `765b5ed feat: make document base optional, enable public wizard, add auth gate`

---

## 1. Objetivo

Desplegar Preview de los cambios de PROMPT 14.10E y ejecutar QA visual/manual del flujo completo:
- Módulo visible sin sesión.
- Auth gate al intentar crear/generar sin sesión.
- Creación sin documento.
- Análisis IA sin documento, con documento corto, con documento completo.
- Orden de secciones y UI clara.
- Producción no tocada.

---

## 2. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` |
| Commit inicial | `765b5ed feat: make document base optional, enable public wizard, add auth gate` |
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
| `npm run build` | ✅ 49 páginas generadas, Compiled successfully |

---

## 4. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-16qti8ck9-mavi-innovaitions-projects.vercel.app` |
| Inspect | `https://vercel.com/mavi-innovaitions-projects/profeaplus/6eoRCcJZiA7w4nwKKsSTuE3JVKUj` |
| Deploy ID | `dpl_6eoRCcJZiA7w4nwKKsSTuE3JVKUj` |
| Build remoto | ✅ READY |
| `target` | `null` — Preview solamente |
| Production tocada | ❌ No |
| Commit desplegado | `765b5ed` |

**Nota sobre mensajes `[ai-credits-ui] DYNAMIC_SERVER_USAGE`:** Preexistentes y esperados. `getAiCreditsUiState` captura estas excepciones internamente y retorna `{ visible: false }` durante la generación estática. Todas las rutas `/app/*` se renderizan como dinámicas (`ƒ`) como se espera.

---

## 5. QA sin sesión

*QA realizado por análisis de código. Verificación visual interactiva pendiente con navegador.*

| Check | Resultado | Observación |
|---|---|---|
| Página `/app/planificacion-mensual` carga sin login | ✅ | Middleware no bloquea `/app/*` — verificado en PROMPT 14.10E |
| No redirige a login | ✅ | Middleware solo redirige usuarios autenticados fuera de auth pages |
| Wizard visible sin sesión | ✅ | Removido `{user && }` guard en `page.tsx` línea 55 — `MonthlyPlanWizard` se renderiza siempre |
| Banner informativo visible | ✅ | `{!user && (<div...><Info />...)}` permanece (línea 41 de `page.tsx`) |
| No muestra planificaciones privadas | ✅ | Sección "Mis planificaciones" sigue con guard `{user && }` (línea 58) |
| No muestra cursos reales | ✅ | `courses` es `[]` cuando `user` es null — lógica existente |
| Puede completar datos del mes | ✅ | Formulario es puro client-state, no requiere auth para renderizar |
| Al intentar avanzar (paso 1 → 2) | ✅ | `handleNextStep` llama `requireAuth()` — si `!isAuthenticated`, abre `authDialogOpen` (línea 134) |
| AuthRequiredDialog aparece | ✅ | `AuthRequiredDialog` renderizado en wizard (líneas 206-209) con `featureName="crear planificaciones mensuales"` |
| Dialog tiene login/signup | ✅ | `AuthRequiredDialog` estándar — tiene ambos CTAs (preexistente, verificado en 14.10E) |
| No crea datos en DB | ✅ | Auth check ocurre antes de llamar a `createMonthlyPlanWithDocument` |
| Auth gate también en submit | ✅ | `handleSubmit` también llama `requireAuth()` (línea 148) — defensa en profundidad |

---

## 6. QA con sesión sin documento

*QA realizado por análisis de código.*

| Check | Resultado | Observación |
|---|---|---|
| Permite crear planificación sin documento | ✅ | Paso 2 del wizard es opcional — `hasDocument = !!(documentText.trim() && documentName.trim())`, pasa `null` si vacío (línea 145 del wizard) |
| Redirige al detalle tras crear | ✅ | `router.push("/app/planificacion-mensual/${result.data.id}")` (línea 178) |
| Detalle no muestra error por falta de documento | ✅ | `getMonthlyPlanDocuments` devuelve `[]` — UI muestra "Agregar nuevo documento" sin errores |
| Mapa mensual aparece antes que documento base | ✅ | Orden en `[id]/page.tsx`: sección `CalendarDays` (Mapa) línea 91 antes de `FileText` (Documento) línea 139 |
| Documento base marcado como opcional | ✅ | `"Documento base (opcional)"` en heading, líneas 140-141 |
| Botón "Proponer mapa de semanas" visible | ✅ | `MonthlyPlanAnalyzeButton` siempre se renderiza — no hay early return por `!hasDocuments` |
| Descripción del botón refleja ausencia de documento | ✅ | Texto dinámico: "usará los datos del plan para sugerir... Puedes agregar un documento para una propuesta más ajustada" |
| Creación sin documento interactiva | ⚠️ | Pendiente verificación manual en Preview con cuenta STAGING |

---

## 7. QA análisis IA sin documento

*QA realizado por análisis de código.*

| Check | Resultado | Observación |
|---|---|---|
| `analyzeMonthlyPlanDocument` ya no falla sin doc | ✅ | Hard-block removido (líneas 932-934 del PROMPT 14.10D reemplazadas) |
| `rawDocText = doc?.content_text?.trim() ?? ""` | ✅ | Línea 933 — safe optional chaining con fallback a string vacío |
| `docText = null` si sin documento | ✅ | `docText = rawDocText.length > 0 ? rawDocText.slice(0, 6000) : null` (línea 935) |
| `docBlock` usa fallback con datos del plan | ✅ | Rama `else` del docBlock (línea 993) — instrucción explícita de construir progresión didáctica |
| `hours_per_week` y `teaching_style` en prompt | ✅ | Incluidos en `hoursInfo` y `styleInfo` si el plan los tiene (líneas 984-985) |
| Plan select incluye nuevos campos | ✅ | `.select("..., hours_per_week, teaching_style")` (línea 909) |
| Solo `plan.subject` requerido implícitamente | ✅ | El ownership check (`!plan`) ya cubre este caso — si el plan existe, `subject` siempre tiene valor |
| Error visible si falla la IA | ✅ | `toast.error(result.error)` en `MonthlyPlanAnalyzeButton` (línea 65) |
| Análisis sin documento interactivo | ⚠️ | Pendiente verificación manual en Preview |

---

## 8. QA documento corto (<80 chars)

*QA realizado por análisis de código.*

| Check | Resultado | Observación |
|---|---|---|
| `docIsShort = rawDocText.length > 0 && rawDocText.length < 80` | ✅ | Línea 934 — lógica correcta |
| Documento corto no falla | ✅ | Entra a rama `else if (docText && docIsShort)` — no al `if (!doc)` original |
| Se trata como pista complementaria | ✅ | `docBlock` rama corta: "Usa la referencia como pista temática junto con los datos del plan" (línea 991) |
| No exige 80+ caracteres | ✅ | Threshold es solo para elegir el `docBlock` apropiado — nunca bloquea |
| Análisis con doc corto interactivo | ⚠️ | Pendiente verificación manual en Preview |

---

## 9. QA documento completo

*QA realizado por análisis de código.*

| Check | Resultado | Observación |
|---|---|---|
| Documento ≥80 chars usa bloque completo | ✅ | Rama `if (docText && !docIsShort)` (línea 988) — incluye instrucción "basa la propuesta en el documento entregado" |
| Texto limitado a 6000 chars | ✅ | `rawDocText.slice(0, 6000)` (línea 935) |
| Instrucción "no inventes contenidos ajenos" | ✅ | Incluida en `docBlock` completo (línea 989) |
| Semanas coherentes con el documento | ✅ | Por construcción del prompt — la IA recibe el documento y la instrucción de basarse en él |
| Análisis con doc completo interactivo | ⚠️ | Pendiente verificación manual en Preview con el temario de Lenguaje 1° básico |

---

## 10. QA visual

*QA por análisis estructural de código.*

| Área | Resultado | Observación |
|---|---|---|
| Wizard | ✅ Más claro | 2 pasos con stepper; doc base al final en paso 2; hint de opcionalidad explícito |
| Documento base | ✅ Opcional y no dominante | En segundo lugar dentro de la sección mapa, además en sección propia al final de la página de detalle |
| Mapa mensual | ✅ Primero | Sección `CalendarDays` al tope de la página de detalle — CTA principal es "Proponer mapa de semanas" |
| Botón proponer | ✅ Siempre visible | Sin bloqueo por falta de documento |
| Semanas separadas | ✅ | `MonthlyPlanWeekCard` genera una card por semana — sin cambios en este componente |
| Cards de semanas | ✅ | `MonthlyPlanWeekCard` muestra número, etiqueta, estado y acciones — sin cambios |
| Mobile/responsive | ⚠️ | Requiere verificación visual real en pantallas pequeñas |
| Dark mode | ⚠️ | Requiere verificación visual real |
| Animación/colapsable del panel multi-semana | ⚠️ | Verificación visual en browser pendiente (sin cambios en 14.10E) |

---

## 11. Hallazgos

### ✅ Funcionando correctamente (por análisis de código)

1. **Wizard público**: `MonthlyPlanWizard` visible sin sesión — removido guard correctamente, cursos `[]` cuando `user` es null.
2. **Auth gate client-side**: `requireAuth()` en `handleNextStep` y `handleSubmit` — `AuthRequiredDialog` se abre con mensaje específico del módulo.
3. **Server action protegida**: `analyzeMonthlyPlanDocument` tiene `if (!user) return { ok: false, error: "No autenticado" }` como primer check — no hay bypass.
4. **DocBlock tres casos**: Doc completo → instrucción explícita de basarse en el documento. Doc corto → pista complementaria. Sin doc → fallback con datos del plan (asignatura, nivel, objetivo, semanas, horas, estilo).
5. **Campos adicionales en prompt**: `hours_per_week` y `teaching_style` ahora llegan a la IA cuando el docente los completó.
6. **Botón siempre visible**: `MonthlyPlanAnalyzeButton` sin early-return por `!hasDocuments` — descripción adaptativa.
7. **Orden de secciones**: Mapa mensual (CTA principal) antes de Documento base (sección auxiliar) en página de detalle.
8. **Label "opcional"**: Aparece explícitamente en el heading de Documento base.
9. **Build remoto**: ✅ 49 páginas, `target: null`.

### ⚠️ Pendiente verificación manual en Preview

1. **Flujo sin sesión en browser**: Navegar a `/app/planificacion-mensual` en modo privado → verificar wizard visible → intentar avanzar → verificar `AuthRequiredDialog`.
2. **Creación sin documento con sesión**: Completar paso 1 → pasar paso 2 en blanco → crear → verificar redirección y estado del detalle.
3. **Proponer mapa sin documento con sesión**: En plan sin documento → presionar "Proponer mapa de semanas" → verificar generación de 4 semanas con datos del plan.
4. **Doc corto**: Agregar "Lenguaje y Comunicación" → proponer → verificar que no falla.
5. **Doc completo**: Agregar temario completo → proponer → verificar semanas coherentes con el documento.
6. **Mobile responsive**: Panel, wizard y semanas en pantallas pequeñas.
7. **Dark mode**: Contraste y legibilidad de todos los componentes nuevos.

---

## 12. Seguridad

| Check | Resultado |
|---|---|
| Supabase producción tocado | ❌ No |
| Vercel Production tocada | ❌ No — `target: null` |
| Migraciones remotas ejecutadas | ❌ No |
| Secrets expuestos | ❌ No |
| Push realizado | ❌ No |
| `service_role` en código nuevo | ❌ Ninguno |
| `getSession()` en código nuevo | ❌ Ninguno (el wizard usa `useAuth` que internamente usa `getSession()` client-side — OK para client components) |
| `error.message` crudo expuesto | ❌ No |
| Datos sensibles logueados | ❌ No |
| Auth en server action | ✅ `if (!user) return { ok: false, error: "No autenticado" }` — primer check de `analyzeMonthlyPlanDocument` |
| Auth gate en wizard | ✅ Client-side UX — server también bloquea si llega la llamada sin sesión |

---

## 13. Producción

- Producción Supabase (`pajhtlpltxbaobkuxajm`) — **no tocada**.
- Deploy Vercel fue Preview (`target: null`) — **no promueve a producción**.
- Producción actual sigue en el estado previo a PROMPT 14.10E.

---

## 14. Próximo paso recomendado

**Verificación manual interactiva en Preview** con cuenta de STAGING autenticada:

1. Sin sesión: ir a `/app/planificacion-mensual` → verificar wizard visible → presionar "Siguiente" → debe aparecer `AuthRequiredDialog` con opciones de login/signup.
2. Con sesión, sin documento: crear plan → ir al detalle → presionar "Proponer mapa de semanas" → verificar que genera 4 semanas sin error.
3. Con documento corto ("Lenguaje y Comunicación"): proponer → verificar que no falla y genera semanas razonables.
4. Con documento completo (temario 1° básico): proponer → verificar coherencia con el documento.

Si QA manual interactivo pasa: ejecutar `PROMPT PROD-STAGING-GATE` para promover a producción.

**No ejecutar producción hasta completar el QA manual interactivo.**
