# PROFEA — Reporte PROMPT 11: Exportación DOCX estable

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit inicial:** `9f3e3a0`

---

## 1. Objetivo

Implementar exportación DOCX server-side estable para informes pedagógicos y documentos institucionales, sin llamar a IA, sin requerir nuevas tablas, y con validación de usuario por cada descarga.

---

## 2. Auditoría inicial

| Área | Estado encontrado | Decisión |
|------|-------------------|----------|
| Librería DOCX | No instalada | Instalar `docx` v9.6.1 |
| Librería PDF | No instalada | Mantener PDF via `window.print()` existente |
| `documents` table | Campo `output_text` (text) — contenido de informes | Usar como fuente de exportación |
| `institutional_documents` table | Campo `content_md` (text NOT NULL) — markdown | Usar como fuente de exportación |
| Report wizard | `handleExportPDF()` via `window.print()` — funcional | Mantener; agregar DOCX en historial |
| Historial informes | Cards sin botón de descarga | Agregar DownloadDocxButton |
| Lista documentos inst. | Solo Copy + Edit | Agregar botón DOCX inline |
| Route handlers export | Ninguno existente | Crear 2 nuevos |
| Microcopy de exportación | Ausente | Agregar en ambas páginas |

---

## 3. Estrategia implementada

| Ítem | Valor |
|------|-------|
| Formato principal | DOCX (Word) — `docx` v9.6.1 |
| Formato fallback | PDF via `window.print()` (existente en wizard) |
| Librería usada | `docx` — pure JS, cero binarios nativos, compatible con Vercel |
| IA utilizada para exportar | NO |
| Uso registrado al exportar | NO |

**¿Por qué DOCX?**  
Los docentes necesitan un archivo editable para ajustar el borrador antes de entregarlo formalmente. DOCX es el formato estándar en colegios chilenos y es editable en Word, Google Docs y LibreOffice.

---

## 4. Archivos creados/modificados

| Archivo | Cambio |
|---------|--------|
| `src/lib/export/document-export.ts` | **CREADO** — utilidades: `ExportDocumentInput`, `sanitizeFilename`, `markdownToDocxParagraphs`, `generateDocxBuffer` |
| `src/app/api/exports/report/[id]/route.ts` | **CREADO** — route handler GET para informes pedagógicos |
| `src/app/api/exports/institutional-document/[id]/route.ts` | **CREADO** — route handler GET para documentos institucionales |
| `src/components/export/download-docx-button.tsx` | **CREADO** — botón Link reutilizable |
| `src/app/app/informes/page.tsx` | **MODIFICADO** — import DownloadDocxButton, botón por card en historial, microcopy |
| `src/components/institutional-documents/institutional-document-list.tsx` | **MODIFICADO** — botón DOCX en CardFooter expandido |
| `src/app/app/documentos-institucionales/page.tsx` | **MODIFICADO** — microcopy de exportación |
| `package.json` + `package-lock.json` | **MODIFICADO** — `docx: ^9.6.1` agregado |

---

## 5. Rutas de descarga

| Ruta | Fuente de datos | Seguridad |
|------|-----------------|-----------|
| `GET /api/exports/report/[id]` | `documents.output_text` | `getUser()` + `.eq("user_id", user.id)` — RLS + check explícito |
| `GET /api/exports/institutional-document/[id]` | `institutional_documents.content_md` | `getUser()` + `.eq("user_id", user.id)` — RLS + check explícito |

Ambas rutas:
- Sin `service_role`
- Devuelven 401 si no hay sesión
- Devuelven 404 si el doc no existe o pertenece a otro usuario
- Devuelven 400 si el contenido está vacío
- Devuelven 500 con `console.error("[DOCX_EXPORT_ERROR]", ...)` si falla la generación

---

## 6. Campos usados por tabla

| Tabla | Campo de contenido | Campos de metadatos |
|-------|--------------------|---------------------|
| `documents` | `output_text` | `doc_type`, `created_at`, `courses(name)` |
| `institutional_documents` | `content_md` | `title`, `document_type`, `created_at` |

---

## 7. Conversión de markdown a DOCX

La función `markdownToDocxParagraphs` en `document-export.ts` convierte:

| Markdown | Resultado DOCX |
|----------|----------------|
| `# Título` | `HeadingLevel.HEADING_1` |
| `## Subtítulo` | `HeadingLevel.HEADING_2` |
| `### Sección` | `HeadingLevel.HEADING_3` |
| `- ítem` o `* ítem` | Párrafo con `• ` prefix + indent |
| Línea vacía | Párrafo espaciador |
| Texto plano | Párrafo justificado |

Nota al pie agregada en todos los documentos:  
`"Documento generado por PROFEA. Revisar y aprobar antes de utilizar."`

---

## 8. Botones integrados

| Módulo | Ubicación | Acción |
|--------|-----------|--------|
| Historial de informes (`/app/informes`) | Card header, junto a la fecha | `DownloadDocxButton` → `/api/exports/report/{id}` |
| Documentos institucionales (`/app/documentos-institucionales`) | CardFooter expandido, junto a Copiar y Editar | `<a>` inline → `/api/exports/institutional-document/{id}` |

---

## 9. Microcopy agregado

| Módulo | Texto |
|--------|-------|
| Informes (historial) | "Puedes descargar los informes como DOCX para revisarlos, editarlos y compartirlos según el protocolo de tu establecimiento." |
| Documentos institucionales | "Los documentos exportados son borradores editables y deben ser revisados antes de su uso formal." |

---

## 10. Errores controlados

| Código | Mensaje al usuario |
|--------|--------------------|
| 401 | "Debes iniciar sesión para descargar este archivo." |
| 404 | "No se encontró el documento solicitado." |
| 400 | "El documento no tiene contenido exportable." |
| 500 | "No se pudo generar el archivo. Intenta nuevamente." |

Log técnico: `console.error("[DOCX_EXPORT_ERROR]", { name, message })` — sin contenido completo, sin datos de estudiantes.

---

## 11. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 37 rutas — 2 nuevas `ƒ` export routes |

---

## 12. Seguridad

| Ítem | Estado |
|------|--------|
| `.env.local` | ✅ No trackeado |
| `supabase/.temp/` | ✅ No trackeado |
| Secretos hardcodeados en export | ✅ Ninguno |
| IA llamada al exportar | ✅ NO — solo `generateDocxBuffer()` |
| `service_role` usado | ✅ NO — solo `createClient()` con cookies |
| RLS respetado | ✅ `eq("user_id", user.id)` explícito + RLS Supabase |
| Logs seguros | ✅ Solo `{ name, message }` — sin contenido ni datos de estudiantes |
| Contenido privado exportado a cliente no autenticado | ✅ Imposible — 401 si no hay sesión |

---

## 13. Limitaciones conocidas

| Limitación | Impacto |
|-----------|---------|
| Solo exporta el campo `output_text` / `content_md` — sin estilos CSS complejos | Bajo — el contenido es texto/markdown |
| Cursivas y negritas inline en markdown (`**bold**`, `*italic*`) no se convierten | Bajo — el contenido de PROFEA usa formato plano |
| PDF en historial de informes sigue siendo `window.print()` (popup) | Bajo — funciona en todos los navegadores modernos |
| El nombre del archivo puede quedar truncado si el título es muy largo (>80 chars) | Mínimo — se sanitiza a 80 chars |

---

## 14. Próximo paso recomendado

**PROMPT 12 — Limpieza final de documentación y release notes para piloto**

Consolidar documentación técnica, redactar release notes v0.1.0-pilot, y revisar checklist de lanzamiento con docentes.
