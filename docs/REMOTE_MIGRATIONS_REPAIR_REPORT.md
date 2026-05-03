# PROFEA — Remote Migrations Repair Report

**Fecha:** 2026-05-03
**Ejecutado por:** PROMPT 7.1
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

**Estado final:** `MIGRATION_SCHEMA_PRESENT` — todos los objetos existen en remoto.

---

## 3. Acción tomada

### Rename + idempotencia + migration repair

Dado que `version` es la PK de `schema_migrations` y ya existe una fila para `20260307000004` (memories), se procedió con la estrategia alternativa:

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

### Historial post-repair (`migration list`)

| Timestamp | Local | Remoto | Estado |
|-----------|:---:|:---:|--------|
| 20260307000004 | ✓ | ✓ | memories — SYNCED |
| 20260307000006 | ✓ | ✓ | messages — **REPARADO** |
| 20260503000000 | ✓ | ✗ | H — PENDING |
| 20260504000000 | ✓ | ✗ | I — PENDING |
| 20260505000000 | ✓ | ✗ | J — PENDING |
| 20260506000000 | ✓ | ✗ | K — PENDING |

---

## 4. Backup

| Ítem | Estado |
|------|--------|
| Docker Desktop activo | ✗ NO — no está corriendo |
| Backup intento anterior (`backup-before-phase-hijk-20260503.sql`) | ✗ 0 bytes — vacío (falló silenciosamente) |
| Backup nuevo (`backup-before-hijk-after-repair-20260503.sql`) | ✗ Falló — requiere Docker |
| Acción requerida | **Iniciar Docker Desktop y re-ejecutar backup antes de db push** |

`supabase db dump --linked` requiere Docker incluso para dumps remotos en la versión CLI v2.84.4.

---

## 5. Migraciones H/I/J/K

| Migración | Descripción | Estado remoto |
|-----------|-------------|:---:|
| `20260503000000_question_bank_resources.sql` | Banco de preguntas + recursos | PENDING |
| `20260504000000_reinforcement_suggestions.sql` | Reforzamiento automático | PENDING |
| `20260505000000_quality_checks.sql` | Quality checker pedagógico | PENDING |
| `20260506000000_institutional_documents.sql` | Documentos institucionales | PENDING |

**No ejecutadas.** Requieren backup válido + autorización explícita `AUTORIZO DB PUSH H-I-J-K`.

---

## 6. Verificación SQL remota

Ejecutada pre-repair para confirmar que el schema de messages ya estaba aplicado.

| Tabla | Existe | RLS | Policies |
|-------|:---:|:---:|---------|
| `messages` | ✓ | ✓ | `"Users can manage own messages"` (ALL) |

Verificación post-push H/I/J/K: **PENDIENTE**

---

## 7. Validaciones finales

| Comando | Resultado |
|---------|-----------|
| `migration repair --status applied 20260307000006` | ✅ OK — applied |
| `migration list` | ✅ Historial limpio, sin duplicados |
| `docker version` | ✗ Docker Desktop no activo |
| Backup | ✗ No generado (requiere Docker) |
| `db push H/I/J/K` | ✗ Pendiente de backup + autorización |

---

## 8. Veredicto

**Historial remoto reparado. Migraciones H/I/J/K pendientes de backup + autorización.**

Para continuar:
1. Iniciar Docker Desktop y esperar a que diga "Docker Desktop is running"
2. Ejecutar: `npx supabase db dump --linked --file "backup-before-hijk-after-repair-20260503.sql"`
3. Verificar que el archivo tenga contenido (no 0 bytes)
4. Responder exactamente: `AUTORIZO DB PUSH H-I-J-K`
