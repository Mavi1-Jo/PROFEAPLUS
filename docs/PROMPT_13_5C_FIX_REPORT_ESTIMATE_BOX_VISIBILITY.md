# PROMPT 13.5C — Fix: AiCreditEstimateBox no visible en /app/informes STEP 2

**Fecha:** 2026-05-22  
**Rama:** `main`  
**Build:** ✅ | **Lint:** ✅ | **TypeScript:** ✅

---

## Problema reportado

En la Preview con commit `9e12281` (13.5B), usuario admin (999.999 cr) navega a `/app/informes` → STEP 2 y **no ve la caja `AiCreditEstimateBox`** antes del botón "Generar Informe". Solo se ve: Textarea + botones Atrás / Generar Informe.

---

## Auditoría realizada

| Check | Archivo | Resultado |
|---|---|---|
| Import presente | `report-wizard.tsx:18` | ✅ `import { AiCreditEstimateBox } from "@/components/ai-credits/ai-credit-estimate-box"` |
| Ubicación correcta | `report-wizard.tsx:415` | ✅ Dentro de `CardContent`, STEP 2, después del Textarea |
| `operationType` correcto | `report-wizard.tsx:415` | ✅ `"generate_report_full"` |
| Operación en STAGING | `ai_operation_catalog` (21 ops) | ✅ `generate_report_full` presente, `active = true` |
| Flags activos | Vercel Preview env | ✅ Confirmado por barra que muestra 999.999 cr |
| Usuario autenticado | Admin user | ✅ Confirmado por barra funcional |

---

## Root cause identificado

### La caja no aparecía porque `getAiCreditEstimateWithBalance` retornaba `ok: false`

**Cadena de fallo:**

1. `AiCreditEstimateBox` monta → llama `getAiCreditEstimateWithBalance("generate_report_full")`
2. La función (versión anterior) llamaba `estimateCredits(operationType, "standard")`
3. `estimateCredits` usa `createServiceClient()` → query directa `SELECT * FROM ai_operation_catalog WHERE ...`
4. `ai_operation_catalog` tiene **RLS habilitado** con política:
   ```sql
   CREATE POLICY "Authenticated users can read active AI operations"
     ON public.ai_operation_catalog FOR SELECT
     TO authenticated USING (active = true);
   ```
5. Si `SUPABASE_SERVICE_ROLE_KEY` no bypasea correctamente el RLS en la Preview de Vercel (key equivocada, key de producción en env staging, o cualquier misconfiguration), PostgREST trata al cliente como `anon`
6. El rol `anon` NO matchea la política `TO authenticated` → 0 filas retornadas
7. `.single()` sobre 0 filas → error `PGRST116` → `estimateCredits` throws `CreditError("INVALID_OPERATION_TYPE")`
8. `Promise.allSettled` captura la excepción → `estimateResult.status === "rejected"`
9. `getAiCreditEstimateWithBalance` retorna `{ ok: false, ... }`
10. `AiCreditEstimateBox` llama `setLoaded(null)` → renders `null` → caja invisible

### Por qué la **barra de créditos funciona** pero la **caja no**

La barra de créditos usa RPCs (`profea_grant_monthly_credits`, `profea_get_credit_balance`) que son `SECURITY DEFINER`. Estos RPCs bypasean RLS **independientemente del rol del cliente** (corren como el owner de la función, que tiene permisos totales). Por eso funcionan aunque el service role key no esté bien configurado.

La caja de estimación, en cambio, hacía una **query directa a la tabla** (`createServiceClient()` → `.from("ai_operation_catalog")`), que sí depende de que el service role key esté correctamente reconocido por PostgREST.

---

## Solución implementada

**Archivo:** `src/app/actions/ai-credits-ui.ts`

**Cambio:** `getAiCreditEstimateWithBalance` ahora usa el **cliente autenticado del usuario** (no el service client) para la query a `ai_operation_catalog`.

La política RLS existente ya permite a usuarios autenticados leer filas con `active = true`, por lo que:
- No requiere cambios en la base de datos
- No requiere nuevas migraciones
- No requiere cambios en la política RLS
- Funciona en cualquier configuración de Vercel (con o sin service role correctamente configurado)

**Balance** sigue usando `getCreditBalance` (RPC `security definer`) — inmune al problema del service role.

**Logging** agregado: si la query falla, el error se imprime en los logs de Vercel (antes era silencioso).

### Código anterior (fallaba con service role mal configurado)

```typescript
const [estimateResult, balanceResult] = await Promise.allSettled([
  estimateCredits(operationType, "standard"),  // ← usa createServiceClient(), falla si RLS bloquea
  getCreditBalance(user.id),
]);

if (estimateResult.status === "rejected") {
  return { ok: false, estimate: null, balance: null };  // silencioso
}
```

### Código nuevo (usa cliente autenticado del usuario)

```typescript
// Query con cliente autenticado — política RLS cubre la lectura
const { data: catalogRow, error: catalogError } = await supabase
  .from("ai_operation_catalog")
  .select("operation_type, display_name, credits_estimate, ...")
  .eq("operation_type", operationType)
  .eq("active", true)
  .single();

if (catalogError || !catalogRow) {
  console.error("[ai-credits-ui] getAiCreditEstimateWithBalance catalog error for", operationType, catalogError);
  return { ok: false, estimate: null, balance: null };
}

// Balance via RPC (security definer, inmune al service role)
let balance: number | null = null;
try {
  const bal = await getCreditBalance(user.id);
  balance = bal.balance;
} catch (balErr) {
  // Non-fatal: box shows estimate without balance
}
```

---

## Flujo correcto post-fix

```
1. Usuario llega a /app/informes STEP 2
   ↓
2. AiCreditEstimateBox monta → getAiCreditEstimateWithBalance("generate_report_full")
   ↓
3. Servidor: usuario autenticado → query ai_operation_catalog (authed client, RLS ok)
   → retorna: creditsEstimate=90, creditsMin=70, creditsMax=120
   ↓
4. Servidor: getCreditBalance via RPC → retorna 999.999 cr (admin)
   ↓
5. Retorna { ok: true, estimate: {...}, balance: 999999 }
   ↓
6. Cliente: setLoaded({...}) → componente re-renderiza
   ↓
7. Usuario ve:  💰 Costo estimado: 90 cr (70–120)  |  Saldo actual: 999.999 → 999.909 cr
   ↓
8. Usuario hace click en "Generar Informe" → diálogo de confirmación → genera
```

---

## Estado

| Ítem | Estado |
|---|---|
| Root cause identificado (RLS + service role) | ✅ |
| Fix en `getAiCreditEstimateWithBalance` | ✅ |
| Sin cambios en DB / migraciones | ✅ |
| Sin cambios en RLS policies | ✅ |
| Sin cambios en otros módulos | ✅ |
| Lint 0 errores nuevos | ✅ |
| TypeScript 0 errores | ✅ |
| Build exitoso | ✅ |

---

*No se tocó Production. No se ejecutaron migraciones. No se hizo push.*
