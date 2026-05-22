# PROMPT 13.5B — Costo de créditos IA visible antes de generar

**Fecha:** 2026-05-22  
**Rama:** `main`  
**Build:** ✅ | **Lint:** ✅ | **TypeScript:** ✅

---

## Problema identificado (auditoría)

En los 5 módulos con confirmación de créditos, `getAiOperationEstimateForUi` se llamaba **después del click** en el botón Generar. El costo estimado solo aparecía dentro del diálogo de confirmación. El usuario no sabía cuánto costaría la operación hasta hacer click.

| Módulo | Archivo | ¿Costo visible antes? | Línea estimate |
|---|---|---|---|
| Banco de preguntas | `generate-questions-button.tsx` | ❌ Solo en diálogo | 101 |
| Recursos pedagógicos | `generate-resource-button.tsx` | ❌ Solo en diálogo | 111 |
| Resumen semanal | `generate-weekly-summary-button.tsx` | ❌ Solo en diálogo | 70 |
| Informe de estudiante | `report-wizard.tsx` | ❌ Solo en diálogo | 167 |
| Documento institucional | `generate-institutional-document-button.tsx` | ❌ Solo en diálogo | 129 |

---

## Solución implementada

### Nueva server action: `getAiCreditEstimateWithBalance`

**Archivo:** `src/app/actions/ai-credits-ui.ts`

Devuelve en un solo round-trip:
- `estimate: AiOperationEstimate | null` — costo estimado, rango min/max
- `balance: number | null` — saldo actual del usuario
- `ok: boolean` — false si sistema desactivado, sin auth, o operación no encontrada

Llama `estimateCredits` y `getCreditBalance` en paralelo con `Promise.allSettled`.
Si el estimate falla, retorna `ok: false`. Si solo el balance falla, retorna estimate con `balance: null`.

### Nuevo componente: `AiCreditEstimateBox`

**Archivo:** `src/components/ai-credits/ai-credit-estimate-box.tsx`

**Props:**
```typescript
interface AiCreditEstimateBoxProps {
  operationType: string | null;
  className?: string;
}
```

**Comportamiento:**
- `useEffect` fetches `getAiCreditEstimateWithBalance(operationType)` al montar y cuando cambia `operationType`
- Se oculta (`return null`) mientras carga o si el sistema está desactivado/no autenticado
- **No causa layout shift** durante loading — renders null, no skeleton
- Muestra cuando loaded y `loaded.operationType === operationType` (evita mostrar estimate stale al cambiar tipo)
- Cancelación de fetch con `useRef` si el componente se desmonta o cambia operationType
- Todo `setState` ocurre en callbacks de Promise, nunca síncronamente en el body del effect (compatible con regla de lint react-compiler)

**Visualización cuando loaded:**
```
[💰] Costo estimado: 150 cr (100–200)  |  Saldo actual: 500 → 350 cr
```

- Si `balanceAfter < 0`: borde naranja + texto "saldo insuficiente" en naranja
- Si sistema off / no auth: render null (invisible, sin romper layout)
- `creditsMin === creditsMax`: oculta el rango para no redundar

### Integración en 5 módulos

| Módulo | Posición del `AiCreditEstimateBox` | Tipo operación |
|---|---|---|
| Banco de preguntas | Antes del botón Generar (dentro del form expandido) | `"generate_question_bank"` (estático) |
| Recursos pedagógicos | Antes del botón Generar | `resolveResourceOperationType(resourceType)` (dinámico) |
| Resumen semanal | Encima del botón, envueltos en `flex flex-col` | `"generate_weekly_summary"` (estático) |
| Informe de estudiante | Dentro de CardContent STEP 2, después del Textarea | `"generate_report_full"` (estático) |
| Documento institucional | Antes de DialogFooter, dentro del form dialog | `"generate_institutional_document"` (estático) |

**Recursos pedagógicos** es el único módulo con tipo dinámico: el `operationType` cambia cuando el usuario cambia el select "Tipo de recurso". El box re-fetcha automáticamente cuando `operationType` cambia (via `useEffect` dependency).

### El diálogo de confirmación (ya simplificado en 13.5A)

Se mantiene como confirmación breve al hacer click en Generar — ya simplificado en 13.5A:
- Recuadro compacto: "Costo estimado: X cr · Rango: A–B cr"
- Botón "Generar · X cr"
- Sin selector ahorro/estándar/completo

---

## Flujo de usuario correcto (post-implementación)

```
1. Usuario abre formulario (banco preguntas, recursos, etc.)
   ↓
2. AiCreditEstimateBox carga automáticamente el estimate
   ↓
3. Usuario ve ANTES DE HACER CLICK:
   "Costo estimado: 150 cr · Saldo actual: 500 → 350 cr"
   ↓
4. Usuario hace click en "Generar"
   ↓
5. Aparece diálogo breve de confirmación con el mismo costo
   ↓
6. Usuario hace click en "Generar · 150 cr" para confirmar
   ↓
7. Generación IA ejecuta, créditos descontados al completar
```

---

## Pendientes documentados

- **Saldo en tiempo real**: el balance se fetch en `mount` del componente — no se actualiza automáticamente si el usuario consume créditos en otra pestaña. Aceptable para MVP.
- **Resumen semanal**: el componente es un botón standalone sin formulario expandible. El estimate box queda siempre visible (no solo al expandir). Comportamiento aceptable — el estimate es contextualmente relevante junto al botón.
- **Informe de estudiante**: el estimate se muestra en STEP 2 (contexto adicional). En STEP 1 (selección de alumno/tipo) no hay estimate. Esto es correcto — el estimate solo aplica en la etapa de generación.

---

## Estado

| Ítem | Estado |
|---|---|
| Auditoría de 5 módulos | ✅ |
| Nueva action `getAiCreditEstimateWithBalance` | ✅ |
| Nuevo componente `AiCreditEstimateBox` | ✅ |
| Integración banco de preguntas | ✅ |
| Integración recursos pedagógicos (dinámico) | ✅ |
| Integración resumen semanal | ✅ |
| Integración informe de estudiante | ✅ |
| Integración documentos institucionales | ✅ |
| TypeScript 0 errores | ✅ |
| Lint 0 errores nuevos | ✅ |
| Build exitoso | ✅ |

---

*No se tocó Production. No se ejecutaron migraciones. No se hizo push.*
