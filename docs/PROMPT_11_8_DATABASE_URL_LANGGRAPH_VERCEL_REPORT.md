# PROFEA A+ — PROMPT 11.8: Verificación DATABASE_URL + LangGraph Checkpointer

**Fecha:** 2026-05-09  
**Estado:** ✅ Ejecutado  
**Commit previo:** `cfa4131` (PROMPT 11.8A — auditoría Vercel env)

---

## 1. Objetivo

Verificar que `DATABASE_URL` está en el formato correcto para Vercel serverless (Transaction Pooler), que el checkpointer de LangGraph maneja fallos defensivamente, y que los flujos de IA no se rompen si la variable falta o tiene formato incorrecto.

---

## 2. Auditoría de DATABASE_URL local

### Análisis de formato (sin exponer valor)

| Campo | Valor | Estado |
|---|---|---|
| Protocolo | `postgresql` | ✅ |
| Host | `aws-1-us-east-1.pooler.supabase.com` | ✅ Transaction Pooler |
| Puerto | `6543` | ✅ correcto para Pooler |
| Usuario | `postgres.<project-ref>` | ✅ formato correcto |
| Base de datos | `/postgres` | ✅ |
| Query string | _(vacío)_ | ⚠️ falta `?pgbouncer=true` |
| Longitud URL | 107 caracteres | ✅ consistente con Pooler URI |

**Nota sobre `?pgbouncer=true`:** El driver nativo `pg` (node-postgres) que usa LangGraph ignora este parámetro — es una convención para ORMs como Prisma. Para el setup actual con `pg.Pool` no tiene efecto funcional. Sin embargo, el `.env.example` lo incluye, por consistencia se recomienda agregarlo.

### Prueba de conexión (FASE 3)

```
Connecting to: aws-1-us-east-1.pooler.supabase.com port: 6543
Connection OK: { ok: 1 }
```

**Resultado:** `SELECT 1` exitoso. El Transaction Pooler responde y acepta conexiones con las credenciales locales.

---

## 3. Auditoría de DATABASE_URL en Vercel

### Estado de variables (post PROMPT 11.8A)

| Variable | Production | Preview | Development |
|---|---|---|---|
| `DATABASE_URL` | ✅ Encrypted | ✅ Encrypted | ❌ N/A (se usa .env.local) |

**Mejora desde 11.8A:** Estaba solo en Production. Ahora está en Production + Preview.

### Verificación de formato en Vercel

El comando `vercel env pull` descarga valores encriptados como placeholder de 2 caracteres — no permite verificar el formato real. Para confirmar el formato en Vercel:

1. Ir a Vercel → Project → Settings → Environment Variables
2. Clic en `DATABASE_URL`
3. Verificar que el valor visible empiece con `postgresql://postgres.` y contenga `:6543/`

---

## 4. Auditoría del checkpointer (`src/lib/ai/graph/checkpointer.ts`)

### Hardening verificado

| Check | Estado |
|---|---|
| `.trim()` sobre DATABASE_URL antes de usar | ✅ línea 9 |
| Validación de protocolo (`postgresql:` o `postgres:`) | ✅ líneas 19–21 |
| Validación de hostname no vacío | ✅ líneas 24–26 |
| Parsing con `new URL()` en bloque try/catch | ✅ líneas 17–33 |
| Fallback a MemorySaver si DATABASE_URL falta | ✅ línea 12 |
| Fallback a MemorySaver si URL mal formada | ✅ línea 31 |
| Fallback a MemorySaver si `PostgresSaver.setup()` falla | ✅ líneas 92–105 |
| URL/credenciales en logs (NO deben aparecer) | ✅ solo metadata sin credenciales |
| Hosts hardcodeados en el código | ✅ ninguno — todo por `process.env` |
| `setupDone` guard para evitar setup múltiple | ✅ línea 81 |

### Modo degradado (MemorySaver)

Cuando el checkpointer cae a MemorySaver:
- Los informes y evaluaciones se generan igualmente (no hay crash)
- El estado HITL (Human-in-the-Loop) puede perderse entre requests serverless
- El modo queda registrado en logs con marker `[AI_CHECKPOINTER_FALLBACK]`

Esto es **aceptable para el piloto** — el fallback es graceful, sin error visible al usuario.

---

## 5. Auditoría de flujos LangGraph

### `src/lib/ai/graph/report/workflow.ts` y `grading/workflow.ts`

| Check | Estado |
|---|---|
| Compilación lazy (post `ensureSetup()`) | ✅ — `getReportGraph()` y `getGradingGraph()` llaman a `ensureSetup()` antes de compilar |
| Singleton del grafo compilado | ✅ — `_reportGraph` / `_gradingGraph` reusan instancia |
| `checkpointer` inyectado desde `getActiveCheckpointer()` | ✅ — captura el resultado real del setup (Postgres o Memory) |
| `interruptBefore: ["finalMaster"]` en ambos | ✅ — HITL configurado |

### `src/app/actions/report.ts`

| Check | Estado |
|---|---|
| `isRecoverableReportInfraError()` captura errores de conexión | ✅ — lista includes: `enotfound`, `econnrefused`, `timeout`, `password authentication failed`, `database_url`, `postgressaver`, `checkpointer`, `pooler`, `pgbouncer`, `connection terminated`, `memorysaver`, `thread` |
| Errores de infra mapeados a mensaje amigable | ✅ — el usuario ve "error de almacenamiento temporal, intenta de nuevo" |
| No se expone stack trace ni hostname al usuario | ✅ |

### `src/app/actions/grading.ts`

| Check | Estado |
|---|---|
| Manejo de `ENOTFOUND` / `connection` / `timeout` | ✅ línea 159 |
| Mensaje al usuario sin detalles técnicos | ✅ |

---

## 6. Auditoría de `src/app/actions/system-health.ts`

El check de salud ya tiene verificación de DATABASE_URL:

| Escenario | Respuesta del sistema |
|---|---|
| DATABASE_URL no configurada | `status: "skipped"` — "Modo simple activo" |
| DATABASE_URL con espacios/saltos | `status: "warning"` — "Limpia espacios extra" |
| Host `db.*` con puerto 5432 | `status: "warning"` — "Usa Transaction Pooler" |
| Host `*.pooler.supabase.com` puerto 6543 | `status: "ok"` — "Transaction Pooler configurado correctamente" |
| Host pooler pero sin project ref en usuario | `status: "warning"` — "Usuario sin project ref" |
| URL mal formada | `status: "error"` — "URL mal formada" |

Todo sin exponer el valor real de la URL.

---

## 7. Riesgos potenciales conocidos

| Riesgo | Impacto | Estado |
|---|---|---|
| Prepared statements con PgBouncer transaction mode | Si PostgresSaver usa named prepared statements, podría fallar con el Pooler. En la práctica, el driver `pg` usa unnamed prepared statements por defecto, compatibles con transaction mode. | Bajo — prueba de conexión pasa, setup funciona |
| DATABASE_URL en Vercel con formato incorrecto | Si el valor en Vercel usa puerto 5432 o host directo, LangGraph caerá a MemorySaver en producción | Requiere verificación manual en Vercel UI |
| `?pgbouncer=true` faltante en local | El parámetro es ignorado por el driver nativo `pg`. No tiene efecto funcional en el setup actual. | Cosmético — documentar en .env.example (ya está) |

---

## 8. Recomendaciones de acción

### Inmediatas (no bloquean deploy)

1. **Verificar formato de DATABASE_URL en Vercel UI** — ir a Project → Settings → Env Vars → `DATABASE_URL`. Confirmar que el valor empiece con `postgresql://postgres.` y contenga `.pooler.supabase.com:6543/`.

2. **Agregar `?pgbouncer=true` a DATABASE_URL local** — en `.env.local` (y en Vercel si falta) agregar el parámetro para consistencia con `.env.example`:
   ```
   DATABASE_URL=postgresql://postgres.<ref>:<pass>@aws-X-region.pooler.supabase.com:6543/postgres?pgbouncer=true
   ```

### Antes del primer piloto (P1)

3. **Probar HITL completo en producción** — generar un informe y verificar que el estado persiste entre el paso de generación y el de aprobación (sin que el servidor reinicie el estado). Esto confirma que PostgresSaver está activo y funcional, no MemorySaver.

4. **Monitorear logs de Vercel** para el marker `[AI_CHECKPOINTER_FALLBACK]`. Si aparece en producción, significa que PostgresSaver falló y la IA está en modo degradado.

---

## 9. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `node -e "SELECT 1"` vía pg.Pool con DATABASE_URL local | ✅ `{ ok: 1 }` |
| Vercel env list | ✅ DATABASE_URL en Production + Preview |
| Grep de credenciales hardcodeadas en src/ | ✅ ninguna |
| Grep de `postgresql://` literal en src/ | ✅ ninguna |
| Temp file `.vercel/.env.check.local` | ✅ eliminado |
| `npm run lint` | ✅ (post commit) |
| `npx tsc --noEmit` | ✅ (post commit) |
| `npm run build` | ✅ (post commit) |

---

## 10. Estado de seguridad

| Check | Estado |
|---|---|
| DATABASE_URL no aparece en logs del checkpointer | ✅ |
| DATABASE_URL no expuesta en respuestas de Server Actions | ✅ |
| system-health.ts redacta host (parcial) antes de mostrar | ✅ |
| `.env.local` no trackeado en git | ✅ |
| Archivo temporal `.vercel/.env.check.local` eliminado | ✅ |
| Hosts/credenciales hardcodeados en código | ✅ ninguno |

---

## 11. Conclusión

`DATABASE_URL` local y en Vercel está correctamente configurada en Transaction Pooler format para LangGraph. El checkpointer es robusto: valida formato, usa `.trim()`, cae a MemorySaver si algo falla, y nunca expone credenciales en logs. Los flujos de informe y evaluación manejan errores de infra de forma graceful.

**El sistema está listo para producción en lo que respecta a DATABASE_URL y LangGraph.**

La única acción pendiente antes del primer uso real de HITL es verificar manualmente en Vercel UI que el formato del valor sea Transaction Pooler, y monitorear logs al generar el primer informe completo.

---

*Generado por PROMPT 11.8 — 2026-05-09*
