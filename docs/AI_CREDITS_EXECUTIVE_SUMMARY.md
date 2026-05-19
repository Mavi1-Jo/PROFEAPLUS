# Resumen ejecutivo — Créditos IA Profe A+

**Fecha:** 2026-05-18
**Estado:** Diseño aprobado, pendiente de implementación
**Documento completo:** `docs/AI_CREDITS_AUDIT_AND_DESIGN.md`

---

## Decisión de planes

| Plan | Precio/mes | Créditos/mes | Precio/crédito |
|---|---|---|---|
| **Aula** | $7.990 CLP | 2.000 | $4,0/cr |
| **Avanza** | $14.990 CLP | 6.000 | $2,5/cr |
| **Potencia** | $24.990 CLP | 15.000 | $1,7/cr |

**Eliminados:** Planes "Pro" ($4.990/200cr) y "Premium" ($9.990/600cr) — insuficientes para uso real.
**Gratis:** 50 créditos al mes (no 10). Suficiente para que el usuario experimente 3–5 operaciones completas.

---

## Por qué créditos y no tokens

| Criterio | Tokens LLM | Créditos Profe A+ |
|---|---|---|
| Comprensible para el usuario | No | Sí |
| Predecible por operación | No (varía) | Sí (fijo por tipo) |
| Independiente del modelo | No | Sí |
| Permite cambiar modelos | Rompe pricing | Transparente |
| Permite multi-modelo futuro | Complejo | Natural |

**Conclusión:** Los créditos abstraen la complejidad del pricing de LLMs. Si mañana se cambia de Gemini a GPT-4o, el usuario sigue pagando lo mismo en créditos; solo se ajusta el ratio interno.

---

## Arquitectura recomendada

```
credit_wallets          → saldo actual por usuario (fuente de verdad)
credit_ledger           → historial inmutable de todos los movimientos
credit_reservations     → reservas temporales durante operaciones en vuelo
ai_operation_catalog    → tabla de precios por tipo de operación
credit_recharge_products → productos de recarga one-shot (Mercado Pago)
monthly_credit_grants   → log de grants mensuales por suscripción
```

**Patrón de consumo:** Reserve → (operación IA) → Commit | Refund

```
1. reserveCredits(userId, operationId, estimatedCost)  → reservationId
2. [ejecutar llamada IA]
3. commitCredits(reservationId, actualCost)            → ledger entry
   OR
   refundCredits(reservationId, reason)                → ledger entry
```

Este patrón evita saldos negativos incluso con alta concurrencia y garantiza idempotencia con `idempotency_key` UNIQUE en `credit_ledger`.

---

## Catálogo inicial de créditos

| Operación | Créditos | Justificación |
|---|---|---|
| Planificación de unidad (semanal) | 80 | Operación flagship — alta complejidad |
| Planificación mensual completa | 200 | 4× semanal + coordinación |
| Evaluación completa (rúbrica + pauta) | 100 | Múltiples documentos |
| Solo rúbrica | 50 | Operación media |
| Solo pauta | 50 | Operación media |
| Guía de aprendizaje | 60 | Output extenso |
| Carta descriptiva | 40 | Output mediano |
| Presentación (10 slides) | 40 | Estructurado |
| Informe de notas | 20 | Corto, datos del usuario |
| OA personalizados | 30 | Generación simple |
| Chat pedagógico (turno) | 5 | Conversacional, frecuente |
| Retroalimentación individual | 15 | Corto pero personalizado |
| Retroalimentación masiva (×25) | 120 | Batch processing |

**Regla de oro:** Una planificación mensual completa (200cr) cuesta $1.400 CLP en plan Avanza. Un profesor ahorra 4–6 horas de trabajo. ROI evidente.

---

## UI recomendada

**Barra de créditos permanente** (sidebar, esquina inferior):
```
[████████░░░░░░] 1.240 / 2.000 cr  Renovación: 14 días
```

**Modal de confirmación antes de operaciones costosas (≥50cr):**
```
Esta operación usa 80 créditos
Saldo actual: 1.240 cr | Quedan: 1.160 cr
[Cancelar]  [Generar →]
```

**Alerta de saldo bajo (<200cr):**
```
⚠ Créditos bajos — Te quedan 180 cr. Renueva tu plan o recarga.
[Recargar créditos]
```

**Historial accesible** en `/app/configuracion` → pestaña "Créditos".

---

## Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Usuario supera límite y se frustra | Alta | Alto | UI preventiva: confirmación pre-operación |
| Webhooks MP duplicados granten créditos dobles | Media | Alto | idempotency_key UNIQUE en ledger |
| Reservas no liberadas (proceso muerto) | Media | Medio | Cron job limpia reservas >30min |
| Migración rompe usuarios activos | Baja | Alto | Migrar saldos con script validado |
| Plan gratuito abusado con multi-cuenta | Baja | Medio | Rate limit por IP + verificación email |

---

## Secuencia de implementación

| Prompt | Qué hace | Riesgo |
|---|---|---|
| **PROMPT 2** | Tablas BD + RLS + seed catálogo | Bajo — solo migraciones |
| **PROMPT 3** | Server functions (reserve/commit/refund) | Medio — lógica crítica |
| **PROMPT 4** | Integración en todas las acciones IA | Alto — toca todos los flujos |
| **PROMPT 5** | UI credit bar + modal confirmación | Bajo — solo visual |
| **PROMPT 6** | Webhooks MercadoPago créditos | Alto — dinero real |
| **PROMPT 7** | Página de precios actualizada | Bajo — solo UI |
| **PROMPT 8** | Historial de créditos | Bajo — solo lectura |
| **PROMPT 9** | Grants mensuales automáticos | Medio — cron job |
| **PROMPT 10** | Planificación mensual nueva | Bajo — feature adicional |

**Orden obligatorio:** PROMPT 2 → 3 → 4 (dependencias duras). Los demás pueden reordenarse.

---

## Veredicto

El sistema de créditos es el cambio más importante del producto desde el lanzamiento. Define directamente los ingresos y la percepción de valor.

**Implementar todo en una sola sesión de trabajo es viable** (10 prompts secuenciales, estimado 4–6 horas de implementación asistida por IA). El riesgo mayor no es técnico sino de UX: el usuario debe entender cuántos créditos tiene y qué consume cada operación **antes de ejecutarla**.

La arquitectura propuesta (ledger + reservas) es production-grade y permite auditoría completa, refunds, y escalabilidad sin cambios de esquema.

---

*Generado como parte de PROMPT 1 — Créditos IA — 2026-05-18*
