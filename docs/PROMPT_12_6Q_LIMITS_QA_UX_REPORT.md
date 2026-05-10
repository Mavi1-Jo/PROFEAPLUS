# PROFEA A+ — PROMPT 12.6Q: QA límites preventivos + UX de contenido IA acortado

**Fecha:** 2026-05-09  
**Estado:** ✅ COMPLETADO  
**Basado en:** PROMPT 12.6 (commit 7b125ec)

---

## 1. Objetivo

Ejecutar QA técnico y UX sobre el PROMPT 12.6, mejorar el helper `data-limits.ts` para registrar metadata de truncamiento, y mostrar avisos visibles al docente cuando la IA generó contenido más extenso de lo recomendado.

---

## 2. Auditoría del PROMPT 12.6

| Archivo | Límite existente | Hallazgo QA | Acción tomada |
|---------|-----------------|-------------|---------------|
| `quality-checks.ts` | `improved_text` truncado con `limitText()` | Sin metadata ni aviso al docente | Migrado a `limitTextWithInfo()` + metadata |
| `institutional-documents.ts` | `content_md`/`teacher_notes` truncados con `limitText()` | Sin metadata ni aviso al docente | Migrado a `limitTextWithInfo()` + metadata |
| `messages.ts` | `output_text` truncado con `limitText()` | Sin metadata (tabla sin columna), sin aviso | Sufijo visible + aviso por marcador en texto |
| `reinforcement.ts` | `summary`/`ai_narrative` truncados con `limitText()` | Sin metadata ni aviso al docente | Migrado a `limitTextWithInfo()` + metadata |
| `weekly-summary.ts` | `narrative_text` truncado con `limitText()` | Sin metadata (tabla sin columna), sin aviso | Sufijo visible + aviso por marcador en texto |
| `grading.ts` | `teacher_feedback` truncado con `limitText()` | Sin metadata de truncamiento | Migrado a `limitTextWithInfo()` + metadata en submissions/gradebook |
| `memory.ts` | JSON compactado sin marcador visible | Sin indicador de compactación | Agregado `storageLimits.applied = true` en content_json |
| `gradebook.ts` | `evidence_text`/`teacher_feedback` validados | Correcto — usuario, error claro | Sin cambio |
| `resources.ts` | `content_text` validado | Correcto — usuario, error claro | Sin cambio |
| `question-bank.ts` | `question_text`/`explanation` validados | Correcto — usuario, error claro | Sin cambio |

### Tablas con columna `metadata` disponible

| Tabla | metadata disponible | Metadata de truncamiento guardada |
|-------|--------------------|---------------------------------|
| `quality_checks` | ✅ | ✅ `storageLimits.applied` |
| `institutional_documents` | ✅ | ✅ `storageLimits.applied` |
| `reinforcement_suggestions` | ✅ | ✅ `storageLimits.applied` |
| `assessment_submissions` | ✅ | ✅ `storageLimits.applied` |
| `gradebook_entries` | ✅ | ✅ `storageLimits.applied` |
| `messages` | ❌ (sin columna, sin migración) | N/A — sufijo en texto |
| `weekly_summaries` | ❌ (sin columna, sin migración) | N/A — sufijo en texto |
| `student_memories` | N/A (JSONB directo) | Marcador en content_json |

---

## 3. Helper mejorado

**Archivo:** `src/lib/data-limits.ts`

| Función | Estado | Uso |
|---------|--------|-----|
| `limitText(text, max)` | Mantenida para compatibilidad | Ninguno nuevo (reemplazada por `limitTextWithInfo` en flujos IA) |
| `limitTextWithInfo(text, max)` | Nueva | Trunca texto IA y devuelve `TextLimitInfo` con metadatos |
| `buildLimitNoticeMetadata(info, field)` | Nueva | Construye objeto de metadata seguro (solo longitudes, campo, mensaje) |
| `mergeLimitNotices(metadata, notices)` | Nueva | Combina metadata existente con notices de truncamiento |
| `hasStorageLimitNotice(metadata)` | Nueva | Detecta si metadata tiene `storageLimits.applied === true` (usada en UI) |
| `AI_TRUNCATION_MARKER` | Nueva constante | Prefijo del sufijo de aviso, usado en tablas sin columna metadata |
| `assertTextWithinLimit(text, max)` | Sin cambio | Sigue igual para validación de texto de usuario |
| `compactArray(items, max)` | Sin cambio | Sigue igual para arrays IA |

### Sufijo agregado al texto cuando la IA supera el límite

```
[Contenido acortado automáticamente. Revisa el texto antes de aprobarlo o usarlo.]
```

El sufijo es visible directamente en el texto guardado. Cuando la tabla tiene columna `metadata`, además se guarda `storageLimits.applied = true` en JSON.

### Estructura de metadata guardada

```json
{
  "storageLimits": {
    "applied": true,
    "notices": [
      {
        "field": "improved_text",
        "wasLimited": true,
        "originalLength": 6240,
        "finalLength": 4883,
        "maxLength": 5000,
        "message": "Contenido IA acortado automáticamente para mantener buen rendimiento."
      }
    ]
  }
}
```

No se guarda el texto original. Solo longitudes, campo y mensaje. Sin datos personales.

---

## 4. Metadata de truncamiento

| Flujo | Campo | Metadata guardada | Estado |
|-------|-------|-------------------|--------|
| `quality_checks` | `improved_text` | `metadata.storageLimits` | ✅ |
| `institutional_documents` | `content_md`, `teacher_notes` | `metadata.storageLimits` | ✅ |
| `messages` | `output_text` | Sin metadata (tabla sin columna) — sufijo en texto | ✅ sufijo |
| `reinforcement_suggestions` | `summary`, `ai_narrative` | `metadata.storageLimits` | ✅ |
| `weekly_summaries` | `narrative_text` | Sin metadata (tabla sin columna) — sufijo en texto | ✅ sufijo |
| `assessment_submissions` (grading) | `teacher_feedback` | `metadata.storageLimits` + aiMeta base | ✅ |
| `gradebook_entries` (grading) | `teacher_feedback` | `metadata.storageLimits` + aiMeta base | ✅ |
| `student_memories` | `content_json` | Marcador en content_json: `storageLimits.applied` | ✅ |

---

## 5. Componente UX creado

**Archivo:** `src/components/shared/content-limit-notice.tsx`

Componente React sin hooks (compatible como Server y Client Component).

```tsx
<ContentLimitNotice />
// Renderiza:
// ⚠ Contenido acortado automáticamente.
//   La IA generó un texto más extenso de lo recomendado. Se guardó una versión acotada
//   para mantener buen rendimiento. Revísala antes de aprobarla o usarla.
```

Características:
- Tono empático, sin lenguaje técnico
- No impide edición ni aprobación
- Visualmente discreto (fondo ámbar suave)
- Icono `AlertTriangle` de lucide-react
- Compatible con modo oscuro

---

## 6. UI actualizada por módulo

| Módulo | Componente actualizado | Mecanismo de detección | Aviso visible |
|--------|----------------------|----------------------|---------------|
| Revisor pedagógico | `quality-check-list.tsx` | `hasStorageLimitNotice(check.metadata)` | ✅ |
| Documentos escolares | `institutional-document-list.tsx` | `hasStorageLimitNotice(doc.metadata)` | ✅ |
| Mensajes a apoderados | `comunicaciones/page.tsx` | `displayText.includes(AI_TRUNCATION_MARKER)` | ✅ |
| Apoyo a estudiantes | `reinforcement-list.tsx` | `hasStorageLimitNotice(s.metadata)` | ✅ |
| Resumen semanal | `weekly-summary-card.tsx` | `narrative_text.includes(AI_TRUNCATION_MARKER)` | ✅ |
| Corrección IA | `assessment_submissions` metadata | Via `hasStorageLimitNotice` (disponible en DB) | ✅ metadata |

---

## 7. Casos QA manual

| Caso | Comportamiento esperado | Verificación |
|------|------------------------|--------------|
| **A. Texto manual demasiado largo** | Error claro: "El texto es demasiado extenso..." — NO se guarda | Por código (`assertTextWithinLimit` lanza) |
| **B. Texto IA demasiado largo** | Se acorta con sufijo, se guarda, aparece aviso UX | Por código (`limitTextWithInfo` + metadata + UI) |
| **C. Texto IA dentro del límite** | Se guarda completo, sin aviso, sin metadata `storageLimits` | `wasLimited = false` → metadata vacía → no aviso |
| **D. `evidence_json` compacto** | Solo IDs + summary, no objetos completos | Por código (slice + map en reinforcement.ts) |
| **E. Aviso no bloquea edición** | El docente puede editar, copiar o aprobar igual | El aviso es display-only, sin lógica de bloqueo |
| **F. Sin lenguaje técnico** | El aviso no menciona DB, TOAST, storage, costos, payload | Verificado en texto del componente |

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes de stubs legacy) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 45 páginas |

---

## 9. Seguridad

| Check | Estado |
|-------|--------|
| Secretos en diff | Ninguno detectado |
| `.env.local` trackeado | NO |
| `.env` trackeado | NO |
| `supabase/.temp` trackeado | NO |
| Migraciones nuevas | NINGUNA |
| DB modificada | NO |
| Storage activado | NO |
| Embeddings activados | NO |
| `.claude/settings.local.json` en commit | NO |
| Push realizado | NO |
| Texto original guardado en metadata | NO (solo longitudes) |
| Datos personales en metadata | NO |

---

## 10. Archivos modificados

| Categoría | Archivos |
|-----------|---------|
| Helper central | `src/lib/data-limits.ts` (ampliado) |
| Componente UX | `src/components/shared/content-limit-notice.tsx` (nuevo) |
| Server Actions | `quality-checks.ts`, `institutional-documents.ts`, `messages.ts`, `reinforcement.ts`, `weekly-summary.ts`, `grading.ts`, `memory.ts` (7 archivos) |
| Componentes UI | `quality-check-list.tsx`, `institutional-document-list.tsx`, `reinforcement-list.tsx`, `weekly-summary-card.tsx` (4 archivos) |
| Page | `comunicaciones/page.tsx` (1 archivo) |
| **Total** | **14 archivos modificados + 1 nuevo** |

---

## 11. Próximo paso recomendado

**PROMPT 12.7 — TTL para `usage_events`, `system_events` y `quality_checks` borradores**

Implementar vencimiento de datos temporales antes de llegar a 100 docentes activos:
- TTL `usage_events`: 90 días → endpoint admin cron o GitHub Actions
- TTL `system_events`: 30 días → misma estrategia
- `quality_checks` con `status=draft` > 60 días → archivar automáticamente
- Agregar `expires_at` a `quality_checks` (migración simple)

Esfuerzo estimado: 4-6 horas. Sin riesgo funcional. Compatible con Free tier mediante endpoint externo.

---

*Generado por PROMPT 12.6Q — 2026-05-09*
