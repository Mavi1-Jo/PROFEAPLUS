# PROFEA A+ — Roadmap ejecutivo de optimización futura de costos de datos

**Versión:** 1.0  
**Fecha:** 2026-05-09  
**Para:** Jorge (fundador/CTO)  
**Basado en:** PROMPT 12.5 — Simulación futura de costos

---

## 1. Diagnóstico

**Hoy:** La base de datos está prácticamente vacía. 1 docente, 1 curso, 1 alumno. Costo en Supabase: $0 (Free tier).

**El problema no es hoy.** Es que el diseño actual guarda texto completo generado por IA directamente en Postgres, sin límites ni vencimiento. Eso está bien para pre-piloto. Empieza a ser un problema cuando llegues a 100 docentes activos.

---

## 2. Riesgo real actual

| Aspecto | Estado hoy |
|---------|-----------|
| Costo mensual Supabase | $0 (Free tier) |
| Tablas con datos reales | ~5 (con pocas filas) |
| Riesgo inminente | Ninguno |
| Acción urgente HOY | Ninguna crítica |

---

## 3. Riesgo futuro

Las dos tablas que más van a pesar cuando haya docentes activos son:

**`institutional_documents`** — Los documentos escolares (informes UTP, actas, comunicados) se guardan como texto completo en Postgres. Un solo documento puede pesar entre 5 y 50 KB. Con 10 documentos/mes por docente, a 1.000 docentes son 10.000 documentos pesados nuevos cada mes.

**`quality_checks`** — El revisor pedagógico guarda el texto original completo MÁS el texto mejorado MÁS 4 campos JSON de análisis, TODO en la misma fila. Con 20 revisiones/mes por docente, escala rápido.

**`usage_events`** — Registro de cada llamada a la IA. Sin vencimiento, crece indefinidamente. Con 200 eventos/mes por docente, a 1.000 docentes son 200.000 filas nuevas cada mes.

---

## 4. Decisiones recomendadas

Tres decisiones clave para el futuro:

### Decisión 1: Limitar el texto que entra a Postgres desde la IA

Hoy las Server Actions de IA no tienen límite de caracteres. Si Gemini devuelve un documento de 30.000 caracteres, entra completo a la base de datos. Agregar un límite en el código (no en la DB) es la solución más simple y sin riesgo. **Esto se puede hacer esta semana.**

### Decisión 2: Mover documentos aprobados a Supabase Storage

Supabase Storage cuesta ~$0.021/GB/mes — 6 veces más barato que el espacio de base de datos. Los documentos escolares aprobados son candidatos perfectos: se generan, el docente los aprueba, y ya no cambian. Movernos puede ahorrar hasta 80% del peso de `institutional_documents`. **Esto se hace antes de los 500 docentes.**

### Decisión 3: Implementar vencimiento de datos temporales

Los borradores de IA que no se usaron no deben quedarse indefinidamente. Un `quality_check` con status=draft que lleva 60 días sin actividad no tiene valor. Lo mismo para logs técnicos (`system_events`) y eventos de uso detallados (`usage_events`). **Esto se implementa antes de los 100 docentes.**

---

## 5. Qué implementar antes de escalar

### Antes de llegar a 50 docentes activos

**Límites de caracteres en IA** — Sin migración, solo editar 6 archivos de Server Actions:
- Documentos escolares: máx 10.000 chars por documento
- Quality checks: máx 5.000 chars texto original/mejorado
- Sugerencias de reforzamiento: máx 1.500 chars narrativa IA
- Mensajes a apoderados: máx 2.000 chars texto editado
- Resúmenes semanales: máx 2.000 chars narrativa

**Reducir duplicación en evidencia** — Las sugerencias de reforzamiento guardan una copia de los datos del libro de notas. Cambiar para que guarden solo referencias (IDs + promedio de nota), no los datos completos.

### Antes de llegar a 100 docentes activos

**Vencimiento de `usage_events`** — Crear una tabla de resumen mensual y eliminar los registros detallados después de 90 días. El resumen ocupa un 5% del espacio del detalle.

**Vencimiento de `system_events`** — Logs técnicos con vencimiento por severidad:
- Info (depuración): 30 días
- Warning: 90 días
- Critical: 1 año

**Vencimiento de quality_checks borradores** — Un borrador de revisión que no se usó después de 60 días se archiva y elimina.

---

## 6. Qué esperar hasta tener piloto

Estas acciones requieren más trabajo y solo tienen sentido con datos reales:

**Storage para documentos** — Requiere refactorizar la creación y visualización de documentos. Vale la pena hacerlo con feedback real del piloto: cuántos docentes crean documentos, cuánto pesan realmente, si los archivan o los eliminan.

**Índices GIN en producción** — Hay 13 índices GIN creados sobre campos JSON que nunca se han usado (todos con 0 consultas). En producción con datos reales, después de 1 mes, se puede confirmar cuáles eliminar con certeza.

**Embeddings y búsqueda semántica** — No hay caso de uso probado aún. Activar pgvector prematuramente añade complejidad y costo sin beneficio claro. Esperar a tener docentes usando la plataforma y pidiendo búsqueda por similitud.

---

## 7. Acciones por prioridad

### Esta semana (P0) — ✅ COMPLETADO (2026-05-09 — PROMPT 12.6)

| Acción | Esfuerzo | Impacto a escala | Estado |
|--------|:---:|:---:|:---:|
| Añadir límites de caracteres en Server Actions IA | 2-4 horas | ⭐⭐⭐⭐⭐ | ✅ PROMPT 12.6 |
| Reducir `evidence_json` a referencias de IDs | 1-2 horas | ⭐⭐⭐ | ✅ PROMPT 12.6 |
| Reducir `source_snapshot` a IDs en weekly_summaries | 1 hora | ⭐⭐⭐ | ✅ (ya era compacto) |
| Metadata de truncamiento + aviso UX al docente | 2-3 horas | ⭐⭐⭐⭐ | ✅ PROMPT 12.6Q |

### Antes del primer mes de piloto (P1) — ✅ COMPLETADO (2026-05-09 — PROMPT 12.7 + 12.7B)

| Acción | Esfuerzo | Impacto a escala | Estado |
|--------|:---:|:---:|:---:|
| TTL para `system_events` | 3-4 horas | ⭐⭐⭐⭐ | ✅ dry-run listo |
| TTL para `usage_events` | 2-3 horas | ⭐⭐⭐⭐⭐ | ✅ dry-run listo |
| Archivar `quality_checks` borradores > 180 días | 2-3 horas | ⭐⭐⭐ | ✅ dry-run + cleanup listo |
| Agregar `expires_at` a `quality_checks` | 1 hora migración | ⭐⭐⭐ | ✅ migración aplicada al remoto |
| UI admin dry-run de retención | 1-2 horas | ⭐⭐⭐⭐ | ✅ en /admin/configuracion |
| Hardening dry-run (OR query + fallback) | 1 hora | ⭐⭐⭐ | ✅ PROMPT 12.7B |
| Ejecución real de limpieza (UI o cron) | pendiente | ⭐⭐⭐⭐⭐ | ⏳ disponible en código, sin UI de disparo |

### Antes de 100 docentes (P2) — ✅ INICIADO (2026-05-09 — PROMPT 12.8)

| Acción | Esfuerzo | Impacto a escala | Estado |
|--------|:---:|:---:|:---:|
| Crear `monthly_usage_summaries` + funciones SQL | 1 día | ⭐⭐⭐⭐⭐ | ✅ PROMPT 12.8 |
| Server Actions y UI admin de agregación | incluido | ⭐⭐⭐⭐ | ✅ PROMPT 12.8 |
| Job de agregación real (cron/endpoint admin) | 2-3 horas | ⭐⭐⭐⭐⭐ | ⏳ pendiente |
| Revisar y eliminar GIN indexes sin uso (post-piloto) | 2-3 horas | ⭐⭐⭐ | ⏳ pendiente |
| Bucket de exportaciones con TTL de 7 días | 2-3 horas | ⭐⭐ | ⏳ pendiente |

### Antes de 500 docentes (P3) — Refactor importante

| Acción | Esfuerzo | Impacto a escala |
|--------|:---:|:---:|
| Mover documentos aprobados a Storage | 2-3 días | ⭐⭐⭐⭐⭐ |
| Rediseño de `institutional_documents` con `content_preview` + `storage_path` | 1 día migración | ⭐⭐⭐⭐ |

### Solo si hay crecimiento real (P4)

| Acción | Cuándo |
|--------|--------|
| Embeddings para memoria de estudiantes (solo plan pagado) | Si docentes piden búsqueda semántica |
| Particionamiento de `usage_events` | Si supera 10 millones de filas |
| Archivado frío en Storage para datos históricos | Si la DB supera 50 GB |

---

## Resumen en una frase

> PROFEA A+ está bien diseñado para el piloto. El único cambio que deberías hacer **esta semana** es agregar límites de caracteres en las Server Actions IA — sin migración, sin riesgo, y protege el diseño ante cualquier escala futura.

---

*Generado por PROMPT 12.5 — 2026-05-09*
