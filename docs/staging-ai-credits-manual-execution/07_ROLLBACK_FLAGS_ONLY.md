> ⚠️ **HISTÓRICO / OBSOLETO (HISTORICAL / OBSOLETE)**
> Este documento es histórico y se conserva únicamente para fines de trazabilidad y auditoría.
> **Los Créditos IA están permanentemente deshabilitados en Profe A+.**
> NO reactivar flags (`AI_CREDITS_UI_ENABLED`, `AI_CREDITS_ENFORCEMENT_ENABLED`), recargas, billeteras ni saldo visible.
> El modelo económico canónico y vigente es **Fair Use / Controles Server-Side** (Gratis + Profe A+ USD 22/mes).

---

# Rollback de emergencia — Solo flags (sin revertir migraciones)

**Aplica a:** Staging `giasausvuiyuygmiriyn` y Producción `pajhtlpltxbaobkuxajm`  
**Premisa:** Las migraciones NO se revierten. Las tablas de créditos quedan intactas y no afectan el funcionamiento legacy cuando los flags están en `false`.

---

## Opciones de rollback según severidad

### Opción A — Rollback inmediato (segundos)

Desactivar `AI_CREDITS_ENFORCEMENT_ENABLED` en Vercel Dashboard:

1. Ir a Vercel Dashboard → Proyecto → Settings → Environment Variables
2. Buscar `AI_CREDITS_ENFORCEMENT_ENABLED`
3. Cambiar valor a `false`
4. Guardar → redeploy automático

**Efecto:** `runWithAiCredits` cae a `fn()` directo (modo legacy). Usuarios no bloqueados. Motor de créditos completamente desactivado.

### Opción B — Ocultar UI de créditos (además de opción A)

Desactivar también `AI_CREDITS_UI_ENABLED`:

1. Buscar `AI_CREDITS_UI_ENABLED`
2. Cambiar valor a `false`
3. Guardar → redeploy automático

**Efecto:** La barra de créditos, el historial y las recargas desaparecen de la UI. No se muestra nada relacionado con créditos al usuario.

---

## Comportamiento con flags en false

| Flag | Valor | Comportamiento |
|---|---|---|
| `AI_CREDITS_ENFORCEMENT_ENABLED` | `false` | Motor de créditos inactivo — todas las operaciones IA pasan sin cobro |
| `AI_CREDITS_UI_ENABLED` | `false` | Sección de créditos oculta en `/app/billing` |
| Ambos | `false` | Sistema completamente invisible — funcionamiento legacy 100% |

---

## Lo que NO ocurre con rollback de flags

- Las tablas de créditos **NO se eliminan**
- Los datos de `credit_wallets`, `credit_lots`, `credit_ledger` **se conservan**
- Las RPCs de créditos **siguen existiendo** en la BD
- `monthly_credit_grants` **conserva** el historial de grants ya ejecutados
- El cron de grants **no se activa** si `CRON_SECRET` no está configurado en Vercel

---

## Escenario: rollback en producción por error crítico

1. Ir a Vercel Dashboard → Proyecto → Settings → Environment Variables
2. `AI_CREDITS_ENFORCEMENT_ENABLED` → `false` → Save
3. Esperar redeploy (normalmente < 60 segundos)
4. Verificar que `/app/billing` carga sin errores
5. Verificar que operaciones IA (generar mensaje, informe) funcionan sin bloqueo
6. Si persisten errores: desactivar también `AI_CREDITS_UI_ENABLED` → `false`
7. Monitorear Vercel logs

---

## Re-activación tras rollback

Para reactivar tras resolver el problema:

1. Verificar que el problema fue identificado y corregido
2. Reactivar `AI_CREDITS_ENFORCEMENT_ENABLED=true`
3. Verificar en staging antes de reactivar en producción
4. Monitorear Vercel logs durante 15 minutos

---

*No se requiere revertir código ni migraciones para un rollback de emergencia.*
