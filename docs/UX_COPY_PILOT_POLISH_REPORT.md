# PROFEA — Reporte PROMPT 9: QA UX y pulido de mensajes piloto

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit inicial:** `6fa28ed`

---

## 1. Objetivo

Pulir la experiencia de usuario, textos, empty states, avisos IA responsable y consistencia visual de PROFEA para que un docente piloto entienda rápidamente qué hacer, qué valor recibe y qué límites tiene la IA.

---

## 2. Archivos auditados

| Archivo | Observación |
|---------|-------------|
| `src/app/app/page.tsx` | Dashboard — onboarding 3 pasos → 5 pasos |
| `src/app/app/layout.tsx` | Sidebar — nombres de módulos inconsistentes |
| `src/app/app/demo-piloto/page.tsx` | Copy ambiguo sobre guardado de datos |
| `src/app/app/banco-preguntas/page.tsx` | Sin aviso IA, título con mayúscula no homologada |
| `src/app/app/recursos/page.tsx` | Sin aviso IA, nombre no homologado |
| `src/app/app/reforzamiento/page.tsx` | Sin aviso IA responsable |
| `src/app/app/revision-pedagogica/page.tsx` | Sin aviso IA |
| `src/app/app/informes/page.tsx` | Título "Generador de Informes" no homologado, sin aviso IA |
| `src/app/app/documentos-institucionales/page.tsx` | Usaba `PublicAppEmptyState` en vez del patrón Info banner |
| `src/components/auth/auth-required-dialog.tsx` | Sin link a demo piloto, copy podía confundir |
| `src/components/question-bank/question-bank-list.tsx` | Empty state genérico sin link demo |
| `src/components/resources/resource-list.tsx` | Empty state genérico sin link demo |
| `src/components/reinforcement/reinforcement-list.tsx` | Empty state genérico sin link demo |
| `src/components/quality-checks/quality-check-list.tsx` | Empty state genérico sin link demo |
| `src/components/institutional-documents/institutional-document-list.tsx` | Empty state básico |
| `src/components/evaluations/evaluation-form.tsx` | "Error inesperado" visible al usuario |

---

## 3. Microcopy central creado

**Archivo:** `src/lib/copy/profea-copy.ts`

| Constante | Uso |
|-----------|-----|
| `PROFEA_COPY.aiDraftNotice` | Aviso en 6 módulos IA: banco, recursos, reforzamiento, revisión, informes, documentos |
| `PROFEA_COPY.noDiagnosisNotice` | Módulo de reforzamiento (aplica IA sobre datos de estudiantes) |
| `PROFEA_COPY.demoNotice` | Demo piloto — aclara que no se guardan datos |
| `PROFEA_COPY.authRequiredTitle` | AuthRequiredDialog — título por defecto |
| `PROFEA_COPY.authRequiredDescription` | AuthRequiredDialog — descripción por defecto |
| `PROFEA_COPY.limitReached` | Reservada para futuros mensajes de billing |
| `PROFEA_COPY.genericRetry` | Reservada para futuros mensajes de error genérico |
| `PROFEA_COPY.sessionLoading` | Reservada para futuros toasts de carga |

---

## 4. Empty states mejorados

| Módulo | Cambio |
|--------|--------|
| Banco de preguntas | Icono + mensaje claro + link a demo piloto |
| Recursos pedagógicos | Icono + mensaje claro + link a demo piloto |
| Reforzamiento | Icono + mención a que el resultado es borrador + link a demo piloto |
| Revisión pedagógica | Icono + descripción del proceso + link a demo piloto |
| Documentos institucionales | Icono + mención a borrador editable + link a demo piloto |

---

## 5. IA responsable

| Módulo | Aviso agregado/mejorado |
|--------|------------------------|
| Banco de preguntas | `PROFEA_COPY.aiDraftNotice` bajo el título (solo para usuarios autenticados) |
| Recursos pedagógicos | `PROFEA_COPY.aiDraftNotice` bajo el título |
| Reforzamiento | `PROFEA_COPY.aiDraftNotice` + `PROFEA_COPY.noDiagnosisNotice` bajo el título |
| Revisión pedagógica | `PROFEA_COPY.aiDraftNotice` bajo el título |
| Informes | `PROFEA_COPY.aiDraftNotice` bajo el título |
| Documentos institucionales | `PROFEA_COPY.aiDraftNotice` en banner visible para autenticados |
| Demo piloto | `PROFEA_COPY.demoNotice` + `PROFEA_COPY.aiDraftNotice` en aviso fijo |

---

## 6. AuthRequiredDialog mejorado

| Elemento | Antes | Después |
|----------|-------|---------|
| Título por defecto | "Crea tu cuenta para usar PROFEA" | "Inicia sesión para continuar" |
| Título con featureName | "Usa X con tu cuenta" | "Inicia sesión para X" |
| Descripción | Explicación técnica sobre plan/datos | Mensaje claro sobre explorar demo vs. crear cuenta |
| Botones | Crear cuenta, Ya tengo cuenta, Seguir explorando | Crear cuenta gratis, Iniciar sesión, Ver demo piloto |

---

## 7. Errores y límites

| Archivo | Cambio |
|---------|--------|
| `src/components/evaluations/evaluation-form.tsx:105` | "Error inesperado" → "No se pudo crear la evaluación. Revisa los datos e intenta nuevamente." |

Los errores en actions (throw Unauthorized, etc.) son técnicos internos, nunca visibles directamente al usuario — no requieren cambio.

---

## 8. Nombres de módulos homologados

| Módulo | Antes | Después |
|--------|-------|---------|
| Evaluar | "Evaluar" | "Evaluación asistida" |
| Banco de preguntas | "Banco" | "Banco de preguntas" |
| Recursos | "Recursos" | "Recursos pedagógicos" |
| Revisión | "Revisión" | "Revisión pedagógica" |
| Resumen | "Resumen" | "Resumen semanal" |
| Documentos | "Documentos" | "Documentos institucionales" |
| Informes | "Generador de Informes" (título página) | "Informes" |
| Recursos (página) | "Biblioteca de Recursos" | "Recursos pedagógicos" |
| Banco (página) | "Banco de Preguntas" | "Banco de preguntas" |

---

## 9. Demo piloto mejorado

- Copy inicial: "sin registrarte ni crear nada" → "para guardar tu propio trabajo necesitas una cuenta"
- Agregado aviso visible: `PROFEA_COPY.demoNotice` + `PROFEA_COPY.aiDraftNotice`
- Sección outputs: "Ejemplos de documentos generados con IA" → "Ejemplos de borradores generados con IA" con descripción del proceso de revisión docente

---

## 10. Dashboard onboarding mejorado

- Checklist: 3 pasos → 5 pasos (curso, estudiantes, evaluación, informe, revisión calidad)
- CTAs claros: "Ver demo piloto" + "Ir a Cursos"
- Para usuarios con cursos: link discreto al demo al pie del bloque de acceso rápido

---

## 11. Documentos institucionales mejorado

- Reemplazado `PublicAppEmptyState` (pantalla de bloqueo grande) por banner Info consistente con el resto de módulos
- Permite ver formularios y contexto incluso sin sesión
- Agrega aviso de IA responsable para usuarios autenticados

---

## 12. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores ni warnings |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 35 rutas compiladas (sin cambios en total) |

---

## 13. Seguridad

| Ítem | Estado |
|------|--------|
| `.env.local` | ✅ No trackeado |
| `supabase/.temp/` | ✅ No trackeado |
| Secretos hardcodeados en `src/` | ✅ Ninguno — solo placeholders en docs y recomendaciones |
| `PROFEA_COPY` y demo | ✅ Sin secretos, sin datos reales |
| Logs de errores | ✅ Errores técnicos solo en `console.error`/`console.warn`, nunca expuestos al usuario |

---

## 14. Riesgos pendientes

| Riesgo | Mitigación |
|--------|-----------|
| Sidebar con nombres más largos puede verse apretado en pantallas pequeñas | El sidebar es `w-64` (256px), suficiente espacio a `text-sm` |
| `PROFEA_COPY` solo usado en 6 puntos — riesgo de que otros módulos sean inconsistentes | Patrón establecido; próximas fases pueden extender el uso |
| Módulos sin aviso IA visible (evaluar, comunicaciones, informes HITL) | Ya tienen mensajes en el wizard o en el output del informe |

---

## 15. Próximo paso recomendado

**PROMPT 10 — Preparación landing pública `/conoce-profea` para captación de piloto**

Actualizar la landing con: embed del demo piloto, testimonios placeholder, formulario de captación de piloto, y mejora del CTA principal.
