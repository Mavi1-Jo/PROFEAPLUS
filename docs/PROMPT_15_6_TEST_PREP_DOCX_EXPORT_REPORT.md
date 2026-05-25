# PROMPT 15.6 — Exportación DOCX Preparación de pruebas

**Fecha:** 2026-05-24
**Rama:** `main`
**Commit base:** `8f7757b` (PROMPT 15.5A — preguntas manuales)
**Commit PROMPT 15.6:** `f664b1a`
**Estado:** ✅ Lint 0 errores, TS 0 errores, Build ✅

---

## 1. Objetivo

Implementar exportación DOCX del material de Preparación de pruebas desde
preguntas ya generadas, sin consumir Créditos IA, usando Storage privado.

---

## 2. Compuerta preguntas generadas

| Campo | Valor al inicio |
|---|---|
| `status` | `blueprint_ready` |
| `questions_count` | `0` |
| Resultado | ⚠️ Compuerta fallida pre-implementación |

La compuerta falla porque el usuario aún no ha presionado "Crear preguntas manuales de prueba" en la preview.
El código implementado valida `status = generated | reviewed` en runtime y rechaza exportar si no hay preguntas.

**QA real pendiente:** presionar botón en preview → verificar `status=generated` → presionar "Generar DOCX".

---

## 3. Auditoría previa

### `test_prep_exports` (schema real)

| Columna | Tipo | Nullable |
|---|---|---|
| id | uuid | NO |
| document_id | uuid | NO |
| user_id | uuid | NO |
| format | text | NO |
| storage_bucket | text | NO |
| storage_path | text | NO |
| file_size_bytes | bigint | YES |
| created_at | timestamp | NO |
| expires_at | timestamp | YES |
| downloaded_at | timestamp | YES |
| deleted_at | timestamp | YES |
| status | text | NO |

_Sin columnas `filename` ni `mime_type`._

### Bucket `test-prep-exports`

| Campo | Valor |
|---|---|
| public | `false` ✅ |
| DOCX MIME | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` ✅ |
| file_size_limit | 20 MB ✅ |
| Políticas INSERT | Autenticado → path `{userId}/...` ✅ |
| Políticas SELECT | Owner → `foldername(name)[1] = auth.uid()` ✅ |

### `docx` package

`docx@9.6.1` — ya instalado en el proyecto.

---

## 4. Builder DOCX

### `src/lib/test-prep-docx.ts`

Tipos exportados:
- `TestPrepDocumentForExport`
- `TestPrepQuestionForExport`
- `TestPrepQuestionOption`

Función principal:
```typescript
export async function buildTestPrepDocxBuffer(args: {
  document: TestPrepDocumentForExport;
  questions: TestPrepQuestionForExport[];
}): Promise<Buffer>
```

**No usa:** Supabase, Gemini, cookies, créditos.

**Estructura generada:**
- Título centrado, negrita, subrayado
- Asignatura, nivel, puntaje total, cantidad de preguntas
- Línea "Nombre estudiante" + "Fecha" para rellenar
- Separador horizontal
- Instrucciones y consejos de estudio (si existen)
- Preguntas agrupadas por `section_label`
  - Alternativas A/B/C/D si `question_type = alternatives`
  - V/F si `question_type = true_false`
  - Líneas en blanco para respuesta en tipos abiertos
  - Puntaje por pregunta
- Clave de respuestas al final (solo si `include_answers = true`)
  - Respuesta correcta
  - Explicación
  - Pasos de cálculo (si existen)
- Footer docente

---

## 5. Action / API implementada

### `exportTestPrepDocumentDocx` — `src/app/actions/test-prep.ts`

```typescript
export async function exportTestPrepDocumentDocx(
  documentId: string
): Promise<ActionResult<{ exportId: string; filename: string }>>
```

**Flujo:**
1. `supabase.auth.getUser()` — sin getSession
2. Carga doc con ownership (`user_id = auth.uid()`)
3. Valida `status ∈ {generated, reviewed}`
4. Carga preguntas con ownership
5. Valida `questions.length > 0`
6. `buildTestPrepDocxBuffer()` → Buffer
7. Nombre archivo: `preparacion-prueba-{slug}-{YYYYMMDDHHM}.docx`
8. Upload a Storage: `{userId}/{documentId}/{filename}`
9. INSERT en `test_prep_exports`
10. `revalidatePath`
11. Retorna `{ exportId, filename }`

### `GET /api/exports/test-prep/[id]` — `src/app/api/exports/test-prep/[id]/route.ts`

**Flujo:**
1. `getUser()` — sin getSession
2. Carga export con ownership + `deleted_at IS NULL`
3. Valida `status = ready`
4. `createSignedUrl(60 segundos)`
5. `NextResponse.redirect(signedUrl)`

---

## 6. Storage privado

| Campo | Valor |
|---|---|
| Bucket | `test-prep-exports` |
| Path | `{userId}/{documentId}/{timestamp}-{slug}.docx` |
| Público | `false` |
| Service role | ❌ No usado |
| Acceso UI | `/api/exports/test-prep/[exportId]` → signed URL temporal |

---

## 7. UI implementada

### `TestPrepExportPanel` — `src/components/test-prep/test-prep-export-panel.tsx`

- Estado sin preguntas → mensaje explicativo
- Estado con preguntas → card "Exportar DOCX"
  - Info "No consume créditos"
  - Botón "Generar DOCX" con spinner
  - Lista últimos 3 exports con botón "Descargar"
  - Fecha y tamaño del archivo
  - Sin exposición de `storage_path` ni `user_id`

### Página actualizada

`src/app/app/preparacion-pruebas/[id]/page.tsx`:
- Reemplaza sección "Exportaciones" anterior ("próximamente") por `<TestPrepExportPanel>`
- Elimina import `FileOutput` no usado

---

## 8. Créditos IA

| Campo | Valor |
|---|---|
| Usa Gemini | ❌ No |
| Usa `runWithAiCredits` | ❌ No |
| Descuenta créditos | ❌ No |
| Genera contenido nuevo | ❌ No — usa contenido ya generado |

---

## 9. Seguridad

| Check | Resultado |
|---|---|
| Usa `service_role` | ❌ No ✅ |
| Usa `getSession()` | ❌ No ✅ |
| Gemini en export | ❌ No ✅ |
| `runWithAiCredits` en export | ❌ No ✅ |
| Expone `storage_path` al cliente | ❌ No ✅ |
| Expone `user_id` al cliente | ❌ No ✅ |
| Bucket público | ❌ No ✅ |
| Share links públicos | ❌ No implementado ✅ |
| Producción tocada | ❌ No ✅ |

---

## 10. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ build exitoso |

---

## 11. QA — pendiente verificación manual

**Paso 1:** Presionar "Crear preguntas manuales de prueba" en:
`https://profeaplus-leomz7c8v-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`

**Paso 2:** Verificar SQL:
```sql
select id, status, total_questions from public.test_prep_documents
where id = 'd2566e31-886d-46db-82ac-9c149ed868da';

select count(*) from public.test_prep_questions
where document_id = 'd2566e31-886d-46db-82ac-9c149ed868da';
```

**Paso 3:** En la nueva preview de PROMPT 15.6:
`https://profeaplus-q9hn19fd8-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`
- Ver panel "Exportaciones" con botón "Generar DOCX"
- Presionar botón → verificar toast
- Descargar DOCX → abrir en Word/LibreOffice
- Verificar: título, asignatura, preguntas, alternativas, clave de respuestas

**SQL post-QA:**
```sql
select id, document_id, format, storage_bucket, file_size_bytes, status, created_at
from public.test_prep_exports
where document_id = 'd2566e31-886d-46db-82ac-9c149ed868da'
order by created_at desc limit 5;

select bucket_id, name, metadata, created_at
from storage.objects
where bucket_id = 'test-prep-exports'
  and name like '%d2566e31-886d-46db-82ac-9c149ed868da%'
order by created_at desc limit 5;
```

---

## 12. Qué NO se implementó

| Funcionalidad | Estado |
|---|---|
| Exportación PDF | ❌ No implementado |
| Share links públicos | ❌ No implementado |
| Ruta pública `/compartir/...` | ❌ No implementado |
| Estadísticas de descarga | ❌ No implementado |
| Ajuste con IA | ❌ No implementado |
| Publicación pública | ❌ No implementado |

---

## 13. Riesgos / pendientes

- La compuerta de preguntas debe cumplirse antes del QA. Si `status != generated`, el botón "Generar DOCX" retorna error amigable.
- Si las políticas de Storage de INSERT usan `with_check` restringido, el upload puede fallar. En ese caso reportar y analizar sin usar service role.
- El DOCX no tiene soporte de imágenes ni tablas avanzadas. Si el docente tiene preguntas con cálculos complejos, los pasos van como texto plano.

---

## 14. Próximo paso recomendado

**QA manual:** abrir preview → crear preguntas manuales → generar DOCX → descargar → verificar el archivo en Word. Si pasa, PROMPT 15.6 queda cerrado y se puede avanzar a PROMPT 15.7 (ajuste manual avanzado o publicación del material).
