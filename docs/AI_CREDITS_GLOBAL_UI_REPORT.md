# Profe A+ — UI global Créditos IA

**Fecha:** 2026-05-19
**Estado:** ✅ Implementado
**Commit:** ver git log
**Reporte anterior:** `docs/AI_CREDITS_ACTIVATION_BRIDGE_REPORT.md`

---

## 1. Objetivo

Crear la primera versión segura de la UI global de Créditos IA: barra de saldo compacta, modal de detalle y estados de seguridad para que la UI nunca rompa la app aunque las migraciones no estén aplicadas, el motor esté en legacy, o la feature flag esté apagada.

---

## 2. Feature flags

| Variable de entorno | Default | Efecto |
|---|---|---|
| `AI_CREDITS_UI_ENABLED` | `false` | Controla si la barra de créditos es visible globalmente |
| `AI_CREDITS_ENFORCEMENT_ENABLED` | `false` | Controla si el motor de créditos se usa para reservas (existente) |

Las dos flags son independientes. La UI puede estar habilitada para pruebas internas antes de activar enforcement. Cuando ambas están en `false`, el layout es idéntico al estado pre-PROMPT 5.

**Para activar la UI:** setear `AI_CREDITS_UI_ENABLED=true` en Vercel → Environment Variables + redeploy.

---

## 3. Server action de estado

**Archivo:** `src/app/actions/ai-credits-ui.ts`

**Función:** `getAiCreditsUiState(): Promise<AiCreditsUiState>`

**Tipo de retorno:**

```typescript
type AiCreditsUiState =
  | { visible: false; reason: "ui_disabled" | "not_authenticated" | "legacy_mode" | "engine_unavailable" | "plan_not_ready" }
  | {
      visible: true;
      mode: "credits";
      balance: number;
      monthlyGrant: number;
      usedThisPeriod: number;
      periodStart: string | null;
      periodEnd: string | null;
      planType: "free" | "aula" | "avanza" | "potencia" | "admin" | "demo";
      status: "normal" | "accelerated" | "low" | "empty";
      activeLots: Array<{ sourceType: string; creditsRemaining: number; expiresAt: string | null }>;
      message: string;
    };
```

**Árbol de decisión:**

```
isAiCreditsUiEnabled() === false → { visible: false, reason: "ui_disabled" }
!user                            → { visible: false, reason: "not_authenticated" }
!isAiCreditsEnforcementEnabled() → { visible: false, reason: "legacy_mode" }
ensureMonthlyCreditsForUser:
  ok=false (engine unavailable)  → { visible: false, reason: "engine_unavailable" }
  ok=false (free/plan_failed)    → { visible: false, reason: "plan_not_ready" }
  ok=true → getCreditBalance:
    error (engine unavailable)   → { visible: false, reason: "engine_unavailable" }
    ok                           → { visible: true, ... con status calculado }
```

**Garantía:** nunca lanza excepciones. Top-level try/catch retorna `{ visible: false }`.

---

## 4. Barra global

**Archivo:** `src/components/ai-credits/ai-credits-bar.tsx`

Client component. Recibe `state: AiCreditsUiState`. Si `!state.visible`, retorna `null` (sin render).

**Layout desktop:**
```
[icono] Créditos IA: 4.820 / 6.000 · Ritmo del mes: correcto [====--------] [Ver detalle]
```

**Layout mobile:**
```
Créditos IA: 4.820 [====--------] [Ver]
```

**Colores según status:**

| Status | Barra | Texto mensaje |
|---|---|---|
| `normal` | `bg-primary` | `text-muted-foreground` |
| `accelerated` | `bg-amber-500` | `text-amber-600 dark:text-amber-400` |
| `low` | `bg-orange-500` | `text-orange-600 dark:text-orange-400` |
| `empty` | `bg-destructive` | `text-destructive` |

**Posición:** entre el mobile header y el contenido principal en `<main>`. En desktop aparece en el borde superior del área de contenido, sin invadir el sidebar.

---

## 5. Modal de detalle

**Archivo:** `src/components/ai-credits/ai-credits-detail-dialog.tsx`

Client component (Dialog de base-ui). Se abre desde el botón "Ver detalle" en la barra.

**Contenido:**
- Nombre del plan (Plan Aula, Plan Potencia, etc.)
- Créditos disponibles (número grande)
- Barra de progreso del período
- Créditos usados / mensuales
- Fecha de renovación del período
- Lotes activos con vencimiento (si existen)
- Texto educativo sobre cómo se consumen créditos
- "Recargas: próximamente"

**Flujo de compra:** NO implementado. Placeholder solamente.

---

## 6. Integración layout

**Archivo:** `src/app/app/layout.tsx`

`getAiCreditsUiState()` se llama en paralelo con `getCurrentAdminAccess()` y `getNavigationPreferences()` en un `Promise.all`. Si falla (timeout, error), retorna `{ visible: false }` sin romper el layout.

```tsx
const [adminAccess, savedPreferences, creditsState] = await Promise.all([
  getCurrentAdminAccess(),
  getNavigationPreferences(),
  getAiCreditsUiState(),
]);

// En el JSX:
<AiCreditsBar state={creditsState} />
```

---

## 7. Estados de uso

| Estado | Condición | Mensaje UI |
|---|---|---|
| `normal` | Uso dentro del ritmo esperado | "Ritmo del mes: correcto" |
| `accelerated` | Uso > 130% del esperado según tiempo transcurrido (y >5% del grant) | "Estás usando créditos más rápido de lo habitual" |
| `low` | balance ≤ 15% del grant mensual | "Te quedan pocos créditos" |
| `empty` | balance ≤ 0 | "Sin créditos disponibles" |

**Cálculo "accelerated":**
```
fractionElapsed = (now - periodStart) / (periodEnd - periodStart)
expectedUsage = fractionElapsed * monthlyGrant
if usedThisPeriod > expectedUsage * 1.3 AND usedThisPeriod > monthlyGrant * 0.05 → accelerated
```

La segunda condición previene falsos positivos el día 1 del mes.

---

## 8. Qué NO se implementó todavía

| Funcionalidad | Motivo |
|---|---|
| Confirmación previa por operación | PROMPT 5.1 — requiere modal por módulo |
| Selector modo ahorro / completo | PROMPT 5.1 — selector en UI por acción IA |
| Recargas de créditos | PROMPT 6 — requiere nuevo flujo de pago |
| Historial ledger avanzado | PROMPT 8 — tabla con detalle de cada operación |
| Barra visible en plan `free` con legacy | Intencional — no confundir con saldo ficticio |
| Barra visible cuando enforcement es false | Intencional — no mostrar saldo no activo |

---

## 9. Validaciones técnicas

| Comando | Resultado | Fecha |
|---|---|---|
| `npm run lint` | ✅ 0 errores (9 warnings pre-existentes) | 2026-05-19 |
| `npx tsc --noEmit` | ✅ 0 errores | 2026-05-19 |
| `npm run build` | ✅ compilado sin errores, 47 rutas | 2026-05-19 |

---

## 10. Seguridad

| Check | Resultado |
|---|---|
| `.env.local` trackeado | ❌ No trackeado ✅ |
| `supabase/.temp/` trackeado | ❌ No trackeado ✅ |
| Secretos en archivos nuevos | ❌ Ninguno ✅ |
| Módulos IA individuales modificados | ❌ Ninguno ✅ |
| MercadoPago modificado | ❌ No ✅ |
| `plans.ts` modificado | ❌ No ✅ |
| Migraciones modificadas | ❌ No ✅ |
| Push realizado | ❌ No ✅ |

---

## 11. Próximo prompt

**PROMPT 5.1 — Confirmación previa por operación cara**

Implementar modal de confirmación antes de generar:
- Informes de estudiantes (`generate_report_full`)
- Banco de preguntas (`generate_question_bank`)
- Recursos guía/worksheet (`generate_teaching_resource_guide`)
- Documentos institucionales (`generate_institutional_document`)
- Resumen semanal (`generate_weekly_summary`)

Patrón: el componente de UI que lanza la acción IA muestra primero un modal con el costo estimado en créditos. Si el usuario confirma, se procede; si cancela, no se hace la llamada.

---

*Generado por PROMPT 5 — UI global Créditos IA — 2026-05-19*
