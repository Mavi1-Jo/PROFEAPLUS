# PROFEA A+ — PROMPT 12.7: Retención/TTL de datos temporales

**Fecha:** 2026-05-09  
**Estado:** ✅ Implementado  
**Basado en:** PROMPT 12.5 (roadmap), PROMPT 12.6Q-B (contexto anterior)

---

## 1. Objetivo

Preparar infraestructura de retención de datos para que PROFEA A+ no acumule indefinidamente:
- `usage_events` — eventos de uso IA/billing detallados
- `system_events` — logs de eventos del sistema
- `quality_checks` — borradores pedagógicos sin uso

Sin borrar datos actuales. Sin ejecución automática. Solo dry-run auditable y reversible.

---

## 2. Auditoría previa

### Tablas auditadas

| Tabla | Columnas clave | expires_at | status/severity | Acción futura |
|-------|---------------|:----------:|:---------------:|---------------|
| `usage_events` | `id, user_id, event_type, units, meta, created_at` | ❌ | — | Eliminar detalle > 90 días |
| `system_events` | `id, user_id, severity, event_type, title, created_at` | ❌ | `'info' 'warning' 'critical'` | Eliminar por severity + edad |
| `quality_checks` | `id, user_id, status, created_at, updated_at` | ❌ (agregado) | `'draft' 'reviewed' 'applied' 'archived'` | Archivar borradores > 180 días |
| `admin_users` | `id, email, role, is_active` | — | `'admin' 'superadmin'` | No tocar |

### Hallazgos de auditoría

- Ninguna de las tres tablas tenía `expires_at` antes de este prompt.
- `quality_checks` ya tiene estado `'archived'` — se usa como soft-delete (preferible a DELETE físico).
- `system_events` permite DELETE físico: no contiene texto docente, solo metadatos de sistema.
- `usage_events` permite DELETE físico: solo contiene `event_type`, `units`, y `meta` JSON técnico.
- Existe `createServiceClient()` en `src/lib/supabase/service.ts` — patrón seguro para operaciones cross-user.
- Acceso admin vía `requireAdmin()` en `src/lib/admin-access.ts` — fuente canónica + fallback env.

---

## 3. Política de retención definida

| Dato | Retención | Acción futura |
|------|----------:|---------------|
| `usage_events` detallados | 90 días | DELETE físico |
| `system_events` severity=info | 30 días | DELETE físico |
| `system_events` severity=warning | 90 días | DELETE físico |
| `system_events` severity=critical | 365 días | DELETE físico |
| `quality_checks` status=draft | 180 días | UPDATE status → 'archived' (soft) |
| `quality_checks` status=applied/reviewed | ciclo escolar | Conservar — NO tocar |

---

## 4. Migración creada

**Archivo:** `supabase/migrations/20260509100000_quality_checks_expires_at.sql`

```sql
alter table public.quality_checks
  add column if not exists expires_at timestamptz;

create index if not exists idx_quality_checks_expires_at
  on public.quality_checks(user_id, expires_at)
  where expires_at is not null;

create index if not exists idx_quality_checks_status_created_at
  on public.quality_checks(user_id, status, created_at);
```

- Columnas agregadas: `expires_at` (timestamptz, nullable)
- Índices agregados: 2 (composite con user_id)
- `db push` ejecutado: NO — será aplicado en próximo deploy a Supabase
- Datos modificados: NO — solo schema

---

## 5. Helper de retención

**Archivo:** `src/lib/data-retention.ts`

| Exportación | Tipo | Descripción |
|-------------|------|-------------|
| `DATA_RETENTION_DAYS` | `const` | Días de retención por target |
| `RetentionTarget` | `type` | Unión de targets válidos |
| `RetentionDryRunResult` | `type` | Resultado de dry-run con conteo |
| `RETENTION_POLICIES` | `const` | Textos de política por target |
| `daysAgoIso(days)` | `fn` | Fecha ISO hace N días (sin imports externos) |
| `formatRetentionCutoff(iso)` | `fn` | Formatea fecha para display (es-CL) |

Sin imports de Supabase, sin secretos — funciones puras.

---

## 6. Server Action admin-only

**Archivo:** `src/app/actions/data-retention.ts`

| Función | Descripción | Auth | Ejecución automática |
|---------|-------------|------|---------------------|
| `getDataRetentionDryRun()` | Cuenta filas afectadas por tabla/política | `requireAdmin()` | NO |
| `runDataRetentionCleanup({ confirm })` | Ejecuta limpieza real; requiere `"RUN_RETENTION_CLEANUP"` | `requireAdmin()` | NO |

**Notas de seguridad:**
- Ambas usan `createServiceClient()` solo después de `requireAdmin()`.
- El service client solo se usa para conteo cross-user y cleanup — no expone datos de contenido.
- `runDataRetentionCleanup` verifica el string de confirmación antes de llamar `requireAdmin()`.
- `quality_checks` borradores son archivados (`status → 'archived'`), no eliminados físicamente.
- Solo se retornan conteos agregados — nunca texto, email ni datos personales.

---

## 7. UI admin dry-run

**Ruta:** `/app/admin/configuracion`  
**Componente:** `src/app/app/admin/configuracion/page.tsx` (modificado)

La sección "Mantenimiento de datos y retención" muestra:

- Aviso informativo: "Esta revisión no elimina información."
- Tabla con columnas: Dato | Política | Fecha de corte | Filas afectadas
- Filas con conteo > 0 se resaltan en ámbar.
- Texto al pie: "La ejecución real de limpieza está deshabilitada en esta interfaz."
- No hay botón de borrar — solo la revisión de dry-run.

---

## 8. Qué NO se borra automáticamente

| Dato | Motivo de exclusión |
|------|---------------------|
| `quality_checks` applied/reviewed | Registros aprobados por docentes — conservar |
| Tablas pedagógicas core | `courses`, `students`, `evaluations`, `assessment_submissions`, `gradebook_entries` — intocables |
| `admin_users` | Gestión de acceso — no son datos temporales |
| Checkpoints LangGraph | `checkpoints`, `checkpoint_writes`, etc. — no tocar |
| Datos de este mes | Todos los cortes excluyen los últimos 30–365 días |

---

## 9. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) |
| `npm run build` | ✅ 45 páginas compiladas |

---

## 10. Seguridad

| Check | Estado |
|-------|--------|
| Secretos detectados | Ninguno |
| `.env.local` trackeado | NO |
| `.env` trackeado | NO |
| `supabase/.temp` trackeado | NO |
| `.claude/settings.local.json` en commit | NO |
| Limpieza real ejecutada | NO |
| Datos borrados | NO |
| Storage activado | NO |
| Embeddings activados | NO |
| LangGraph modificado | NO |
| Push realizado | NO |
| Texto personal en dry-run | NO (solo conteos) |

---

## 11. Commit

```
feat: add safe data retention dry-run
```

---

## 12. Próximo paso recomendado

**PROMPT 12.8 — monthly_usage_summaries + job de agregación**

Crear tabla `monthly_usage_summaries` y job de agregación mensual para comprimir el detalle de `usage_events` en un resumen mensual antes de eliminarlo. Esto completa la P2 del roadmap de optimización de costos.

*Generado por PROMPT 12.7 — 2026-05-09*
