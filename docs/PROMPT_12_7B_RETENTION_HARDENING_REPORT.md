# PROFEA A+ — PROMPT 12.7B: Hardening retención dry-run

**Fecha:** 2026-05-09  
**Estado:** ✅ Implementado  
**Basado en:** PROMPT 12.7 (commit c83132e)

---

## 1. Objetivo

Corregir dos riesgos detectados en la implementación del PROMPT 12.7 antes de avanzar a `monthly_usage_summaries`:

1. Conteo de `quality_checks` con `Math.max` subcuenta registros cuando ambos grupos (por edad y por `expires_at`) son parcialmente distintos.
2. La query que usa `expires_at` podría fallar si la migración no estaba aplicada al remoto, rompiendo todo el dry-run.

---

## 2. Hallazgos corregidos

| Hallazgo | Riesgo | Corrección aplicada |
|---|---|---|
| `Math.max(qcDraftByAge, qcDraftByExpiry)` — subcuenta la unión real de ambos grupos | Alto: puede reportar menos filas que las realmente elegibles | Reemplazado por query única `.or(created_at.lt.X, expires_at.lt.Y)` que calcula la unión exacta |
| Query `expires_at.not.is.null + expires_at.lt.now` falla si la columna no existe en remote | Medio: crashea el `Promise.all` entero, la UI muestra error total | Fallback secuencial: si el OR falla, se usa solo `created_at.lt.cutoff`. Error logeado con `[DATA_RETENTION_EXPIRES_AT_FALLBACK]` |
| UI admin muestra error genérico sin contexto diagnóstico | Bajo: admin no sabe si es error de migración o de conexión | Mensaje mejorado: "Revisa migraciones pendientes o variables de conexión". Error logeado en server con `[ADMIN_RETENTION_UI_ERROR]` |
| Migración `20260509100000_quality_checks_expires_at.sql` no aplicada al remoto | Medio: `expires_at` consultado pero sin existir | `npx supabase db push` aplicado en esta sesión |

---

## 3. Cambios en dry-run (`getDataRetentionDryRun`)

**Antes:**
```typescript
const [
  { count: qcDraftByAge },
  { count: qcDraftByExpiry },
] = await Promise.all([
  supabase.from("quality_checks").select(...).eq("status", "draft").lt("created_at", qcDraftCutoff),
  supabase.from("quality_checks").select(...).eq("status", "draft").not("expires_at", "is", null).lt("expires_at", now),
]);
const qcTotal = Math.max(qcDraftByAge ?? 0, qcDraftByExpiry ?? 0); // INCORRECTO
```

**Después:**
```typescript
const { count: combinedCount, error: qcError } = await supabase
  .from("quality_checks")
  .select("*", { count: "exact", head: true })
  .eq("status", "draft")
  .or(`created_at.lt.${qcDraftCutoff},expires_at.lt.${nowIso}`); // UNIÓN REAL

if (qcError) {
  // Fallback si expires_at no existe en el schema remoto
  console.warn("[DATA_RETENTION_EXPIRES_AT_FALLBACK]", { message: qcError.message, code: qcError.code });
  const { count: fallbackCount } = await supabase
    .from("quality_checks").select(...).eq("status", "draft").lt("created_at", qcDraftCutoff);
  qcDraftCount = fallbackCount ?? 0;
} else {
  qcDraftCount = combinedCount ?? 0;
}
```

**Por qué es correcto:**
- La query OR via PostgREST cuenta exactamente los registros donde `created_at < cutoff` O `expires_at < now()`, que es la unión sin duplicar.
- `Math.max` no es equivalente a unión — si el grupo A tiene 10 filas y el grupo B tiene 5 distintas, `Math.max` devuelve 10 en vez de 15.

---

## 4. Cambios en cleanup real (`runDataRetentionCleanup`)

Misma corrección: el UPDATE de archivado de quality_checks usa `.or()` con fallback idéntico al dry-run. Antes usaba solo `created_at < cutoff`, ahora incluye también `expires_at < now()` cuando la columna existe.

---

## 5. Estado de migración

| Migración | Estado antes de 12.7B | Estado después de 12.7B |
|---|---|---|
| `20260509100000_quality_checks_expires_at.sql` | Local only (pendiente) | ✅ Aplicada al remoto con `db push` |

**Criterios para aplicar `db push`:**
- Working tree limpio (solo `.claude/settings.local.json` modificado): ✅
- Migración exactamente la esperada (add column if not exists + 2 indexes): ✅
- Sin otras migraciones pendientes peligrosas: ✅
- Migración segura y reversible: ✅

---

## 6. UI admin fallback

El bloque try/catch en `configuracion/page.tsx` ya existía. Se mejoró:
- `catch` ahora captura y logea el error en server: `console.error("[ADMIN_RETENTION_UI_ERROR]", err)`.
- Mensaje al usuario mejorado: "No fue posible calcular la retención en este momento. Revisa migraciones pendientes o variables de conexión."
- Las otras secciones de la página (acceso admin) siguen renderizando normalmente.

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) |
| `npm run build` | ✅ 45 páginas |
| `npx supabase migration list` | ✅ `20260509100000` ahora aparece en Remote |
| `npx supabase db push` | ✅ Migración aplicada exitosamente |

---

## 8. Seguridad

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
| Push de código | NO |

---

## 9. Commit

```
fix: harden data retention dry-run
```

---

## 10. Próximo paso recomendado

**PROMPT 12.8 — `monthly_usage_summaries` + job de agregación de `usage_events`**

Crear tabla de resúmenes mensuales de uso y un endpoint/job que compacte el detalle antes de eliminarlo.

*Generado por PROMPT 12.7B — 2026-05-09*
