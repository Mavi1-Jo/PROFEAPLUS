# PROFEA — Remote Migrations Repair Report

**Fecha:** 2026-05-03
**Ejecutado por:** PROMPT 7.1 + PROMPT 8
**Rama:** `main`

---

## 1. Problema detectado

- `db push` falló en: `20260307000004_messages.sql`
- Error exacto: política `"Users can manage own messages"` ya existe remotamente
- Causa raíz: **Dos archivos locales compartían el mismo timestamp `20260307000004`:**
  - `20260307000004_memories.sql` → registrado en `schema_migrations` (name='memories')
  - `20260307000004_messages.sql` → NO registrado (schema aplicado en remoto, sin registro)
- La tabla `schema_migrations` tiene PK = `version` únicamente, por lo que no puede tener dos filas para el mismo timestamp.
- `migration repair --status applied 20260307000004` hubiera fallado por conflicto de PK.

---

## 2. Verificación de migración antigua (`20260307000004_messages.sql`)

Verificación ejecutada via `npx supabase db query --linked`.

| Objeto | Tipo | Existe remoto | Nota |
|--------|------|:---:|------|
| `public.messages` | TABLE | ✓ | Columnas base + columnas de migraciones posteriores |
| `idx_messages_user_created` | INDEX | ✓ | |
| `idx_messages_user_type` | INDEX | ✓ | |
| RLS en `messages` | ROW SECURITY | ✓ | `rowsecurity = true` |
| `"Users can manage own messages"` | POLICY (ALL) | ✓ | Confirmado en `pg_policies` |

**Estado:** `MIGRATION_SCHEMA_PRESENT` — todos los objetos existían en remoto antes del repair.

---

## 3. Acción tomada (PROMPT 7.1)

### Rename + idempotencia + migration repair

Dado que `version` es la PK de `schema_migrations` y ya existía una fila para `20260307000004` (memories), se procedió con la estrategia alternativa:

1. **Creado** `supabase/migrations/20260307000006_messages.sql` — versión idempotente:
   - `CREATE TABLE IF NOT EXISTS`
   - `CREATE INDEX IF NOT EXISTS`
   - `DROP POLICY IF EXISTS "Users can manage own messages"` antes del `CREATE POLICY`
2. **Eliminado** `supabase/migrations/20260307000004_messages.sql` (timestamp duplicado)
3. **Ejecutado** `npx supabase migration repair --status applied 20260307000006`

### Resultado del repair

```
Repaired migration history: [20260307000006] => applied
Finished supabase migration repair.
```

---

## 4. Backup

| Ítem | Estado |
|------|--------|
| Docker Desktop activo (PROMPT 8) | ✅ SÍ |
| Backup (`backup-before-hijk-after-repair-20260503.sql`) | ✅ 54116 bytes |
| Backup anterior (`backup-before-phase-hijk-20260503.sql`) | ✗ 0 bytes (falló en sesión anterior sin Docker) |

---

## 5. db push H/I/J/K (PROMPT 8)

Ejecutado: `npx supabase db push`

```
Applying migration 20260503000000_question_bank_resources.sql...
Applying migration 20260504000000_reinforcement_suggestions.sql...
Applying migration 20260505000000_quality_checks.sql...
Applying migration 20260506000000_institutional_documents.sql...
Finished supabase db push.
```

### Historial post-push (`migration list`)

| Timestamp | Local | Remoto | Estado |
|-----------|:---:|:---:|--------|
| 20260307000004 | ✓ | ✓ | memories — SYNCED |
| 20260307000006 | ✓ | ✓ | messages — REPARADO + SYNCED |
| 20260503000000 | ✓ | ✓ | H — **APLICADA** |
| 20260504000000 | ✓ | ✓ | I — **APLICADA** |
| 20260505000000 | ✓ | ✓ | J — **APLICADA** |
| 20260506000000 | ✓ | ✓ | K — **APLICADA** |

---

## 6. Verificación SQL remota post-push

| Tabla | Existe | RLS | Policies |
|-------|:---:|:---:|---------|
| `question_bank_items` | ✓ | ✓ (true) | SELECT / INSERT / UPDATE / DELETE owner-only |
| `teaching_resources` | ✓ | ✓ (true) | SELECT / INSERT / UPDATE / DELETE owner-only |
| `reinforcement_suggestions` | ✓ | ✓ (true) | SELECT / INSERT / UPDATE / DELETE owner-only |
| `quality_checks` | ✓ | ✓ (true) | SELECT / INSERT / UPDATE / DELETE owner-only |
| `institutional_documents` | ✓ | ✓ (true) | SELECT / INSERT / UPDATE / DELETE owner-only |

---

## 7. Validaciones técnicas finales

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npm run build` | ✅ 33 páginas compiladas |
| `npm test` (tsc --noEmit) | ✅ Sin errores de tipos |
| `migration list` | ✅ Historial 100% sincronizado |
| Runtime localhost:3000 | ✅ Todas las rutas H/I/J/K responden 200 |

### Rutas validadas

| Ruta | Estado |
|------|--------|
| `/` | 307 → /app |
| `/app` | 200 |
| `/app/banco-preguntas` | 200 |
| `/app/recursos` | 200 |
| `/app/reforzamiento` | 200 |
| `/app/revision-pedagogica` | 200 |
| `/app/documentos-institucionales` | 200 |
| `/conoce-profea` | 200 |

---

## 8. Seguridad

| Verificación | Estado |
|---|---|
| `.env.local` trackeado | ✗ NO — correcto |
| `supabase/.temp/` trackeado | ✗ NO — correcto |
| Credenciales hardcodeadas en `src/` | ✗ NO — ninguna |
| Claves via `process.env` únicamente | ✅ Confirmado |

---

## 9. Veredicto

**Migraciones remotas reparadas y H/I/J/K aplicadas. Proyecto listo para configurar deploy hosting.**

Próximo paso: PROMPT 9 — configurar variables de entorno en hosting (Vercel/Railway) y ejecutar deploy controlado.
