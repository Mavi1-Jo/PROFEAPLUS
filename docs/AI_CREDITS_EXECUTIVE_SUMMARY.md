# Resumen ejecutivo — Créditos IA Profe A+

**Fecha:** 2026-05-18
**Estado:** Diseño corregido (PROMPT 1.1), pendiente de implementación
**Documento completo:** `docs/AI_CREDITS_AUDIT_AND_DESIGN.md`

---

## Decisión de planes

| Plan | Precio/mes | Créditos/mes | Precio/crédito |
|---|---|---|---|
| **Aula** | $7.990 CLP | 2.000 | $4,0/cr |
| **Avanza** | $14.990 CLP | 6.000 | $2,5/cr |
| **Potencia** | $24.990 CLP | 15.000 | $1,7/cr |

**Eliminados:** Planes "Pro" ($4.990/200cr) y "Premium" ($9.990/600cr) — insuficientes para uso real.
**Plan gratis/demo:** Pendiente de definición final. Se recomienda pocos créditos promocionales para probar funciones livianas, con protección antiabuso. No implementar sin aprobación explícita.

---

## Recargas y estrategia comercial

| Producto | Precio | Créditos | Costo/crédito |
|---|---:|---:|---:|
| Plan Aula | $7.990 | 2.000 | ~$4,00 |
| Plan Avanza | $14.990 | 6.000 | ~$2,50 |
| Plan Potencia | $24.990 | 15.000 | ~$1,67 |
| Recarga 1.000 | $4.990 | 1.000 | ~$4,99 |
| Recarga 3.000 | $11.990 | 3.000 | ~$4,00 |
| Recarga 6.000 | $19.990 | 6.000 | ~$3,33 |

**Las recargas son intencionalmente más caras por crédito que los planes** para mantener el incentivo de upgrade. Los créditos de recarga **vencen a los 90 días** desde la compra. Los créditos mensuales del plan **no se acumulan** — se reinician cada ciclo. El sistema consume primero los créditos con vencimiento más próximo.

**Señal de upgrade:** Si un usuario compra 2+ recargas en el mismo ciclo mensual, la UI debe sugerirle subir de plan.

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
credit_wallets           → saldo total rápido por usuario (suma de lotes activos)
credit_lots              → lotes de créditos con vencimiento (mensuales y recargas)
credit_ledger            → historial inmutable de todos los movimientos
credit_reservations      → reservas temporales durante operaciones en vuelo
ai_operation_catalog     → tabla de precios por tipo de operación
credit_recharge_products → productos de recarga one-shot (Mercado Pago)
monthly_credit_grants    → log de grants mensuales por suscripción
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

Los valores son rangos de estimación. El sistema usa el punto medio por defecto y ajusta al costo real al confirmar (commit). Ver catálogo completo con modos ahorro/estándar/completo en `docs/AI_CREDITS_AUDIT_AND_DESIGN.md`.

| Operación | Rango (cr.) | Estimación | Confirmación previa |
|---|---|---:|---|
| Mensaje a apoderado | 5–12 | 8 | No |
| Revisión pedagógica de texto | 8–18 | 12 | No |
| Corrección con IA (por envío) | 10–25 | 15 | No |
| Informe breve | 30–50 | 40 | Sí |
| Planificación de una clase | 40–90 | 65 | Sí |
| Informe completo con evidencia | 70–120 | 90 | Sí |
| Banco de 10 preguntas | 80–160 | 120 | Sí |
| Recurso simple (guía/actividad) | 80–140 | 100 | Sí |
| Resumen semanal | 80–180 | 100 | Sí |
| Guía imprimible completa | 120–220 | 170 | Sí |
| Documento escolar institucional | 160–350 | 250 | Sí |
| Planificación semanal | 180–350 | 265 | Sí |
| Mapa mensual | 350–700 | 525 | Sí |
| Presentación solo texto *(futuro)* | 450–800 | 625 | Sí |
| Presentación con imágenes *(futuro)* | 1.200–2.400 | 1.800 | Sí |
| Mes completo (planif. + materiales) *(futuro)* | 3.000–6.000 | 4.500 | Sí |

**Regla de oro:** Una planificación semanal (265cr estimados) en Plan Avanza cuesta ~$664 CLP. Un profesor ahorra 3–5 horas de trabajo. ROI evidente.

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

*Generado por PROMPT 1 — Créditos IA — 2026-05-18*  
*Corregido por PROMPT 1.1 — Corrección documental — 2026-05-19*
