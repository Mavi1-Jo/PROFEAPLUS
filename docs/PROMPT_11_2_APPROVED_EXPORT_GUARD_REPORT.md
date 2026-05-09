# PROFEA A+ — PROMPT 11.2 Exportación con aprobación docente

**Fecha:** 2026-05-09

---

## 1. Objetivo

Bloquear la exportación de documentos escolares/institucionales hasta que el docente los apruebe explícitamente, cumpliendo la regla central de PROFEA A+: la IA asiste, pero el docente siempre revisa y aprueba antes de usar o exportar documentos finales.

---

## 2. Auditoría previa

| Elemento | Resultado |
|---|---|
| Estados disponibles | `draft`, `reviewed`, `approved`, `archived` (CHECK en migración) |
| Campo `approved_at` | ✅ Existe en schema (`timestamptz`, nullable) |
| Endpoint de exportación | `src/app/api/exports/institutional-document/[id]/route.ts` |
| Validación previa de `status` | ❌ No existía — cualquier estado podía exportar |
| Acción de aprobar existente | ✅ `updateInstitutionalDocumentStatus(id, "approved")` setea `approved_at = now()` |
| Botón UI previo | ❌ Siempre visible independiente del estado |

---

## 3. Regla de negocio implementada

Un documento escolar solo puede exportarse si cumple las tres condiciones simultáneamente:

| Condición | Implementación |
|-----------|---------------|
| Pertenece al usuario autenticado | `.eq("user_id", user.id)` en query |
| Tiene contenido | `doc.content_md?.trim()` |
| `status === "approved"` | Validación explícita → HTTP 403 si no cumple |

---

## 4. Cambios server-side

| Archivo | Cambio | Estado |
|---|---|---|
| `src/app/api/exports/institutional-document/[id]/route.ts` | Agrega `status` al `select`; valida `doc.status !== "approved"` → HTTP 403 con mensaje claro | ✅ |

Mensaje HTTP 403: `"Debes aprobar este documento antes de exportarlo."`

---

## 5. Cambios UI

| Archivo | Cambio | Estado |
|---|---|---|
| `src/components/institutional-documents/institutional-document-list.tsx` | Botón DOCX activo (`<a>`) solo si `status === "approved"`; si no, span deshabilitado con `cursor-not-allowed` y `title` explicativo | ✅ |
| `src/components/institutional-documents/institutional-document-list.tsx` | Aviso amber visible bajo botones cuando `status !== "approved"`: "Aprueba este documento para habilitar la descarga en DOCX." | ✅ |

---

## 6. Estados docentes

| Estado técnico | Texto docente | Exportación |
|---|---|---|
| `draft` | Borrador | ❌ Bloqueada |
| `reviewed` | Revisado | ❌ Bloqueada |
| `approved` | Aprobado | ✅ Habilitada |
| `archived` | Archivado | ❌ Bloqueada |

El flujo de aprobación ya existía: botón "Aprobar" en `CardFooter` llama a `updateInstitutionalDocumentStatus(id, "approved")`, que setea `approved_at = now()` y revalida `/app/documentos-institucionales`.

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 8. Seguridad

| Check | Resultado |
|-------|-----------|
| `.env.local` trackeado | ❌ No ✅ |
| `supabase/.temp/` trackeado | ❌ No ✅ |
| Secrets hardcodeados | ❌ Ninguno ✅ |
| Migraciones nuevas | ❌ No requeridas ✅ |
| Cambios de auth/billing/nav | ❌ No afectados ✅ |
| Exportación de informes de estudiantes | ❌ No afectada ✅ |
| Push | ❌ No realizado ✅ |

---

## 9. Commit

Ver hash en `git log --oneline`.

---

## 10. Próximo paso recomendado

**PROMPT 11.3** — Conectar corrección IA aprobada directamente con `gradebook_entries`, o continuar con otros hallazgos del QA exhaustivo.
