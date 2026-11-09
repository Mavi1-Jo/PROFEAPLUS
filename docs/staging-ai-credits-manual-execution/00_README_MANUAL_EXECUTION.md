> ⚠️ **HISTÓRICO / OBSOLETO (HISTORICAL / OBSOLETE)**
> Este documento es histórico y se conserva únicamente para fines de trazabilidad y auditoría.
> **Los Créditos IA están permanentemente deshabilitados en Profe A+.**
> NO reactivar flags (`AI_CREDITS_UI_ENABLED`, `AI_CREDITS_ENFORCEMENT_ENABLED`), recargas, billeteras ni saldo visible.
> El modelo económico canónico y vigente es **Fair Use / Controles Server-Side** (Gratis + Profe A+ USD 22/mes).

---

# Profe A+ — Ejecución manual de migraciones en Supabase STAGING

**Proyecto STAGING autorizado:** `giasausvuiyuygmiriyn`  
**Producción PROHIBIDA:** `pajhtlpltxbaobkuxajm` — NO ejecutar aquí bajo ninguna circunstancia  
**Modo:** SQL Editor de Supabase Dashboard — sin CLI, sin `supabase db push`  
**Migraciones activas:** 27 (2 archivos `remote_only` son marcadores, ya excluidos de estos grupos)  

---

## Verificación visual OBLIGATORIA antes de empezar

En el Dashboard de Supabase, antes de ejecutar cualquier SQL:

1. URL contiene `giasausvuiyuygmiriyn`
2. Nombre del proyecto visible en header — debe ser el proyecto staging, NO producción
3. Sección "Table Editor" está vacía o tiene solo tablas de sistema (proyecto limpio)
4. Confirmar visualmente que NO estás en `pajhtlpltxbaobkuxajm`

---

## Grupos de ejecución

| Grupo | Archivo | Migraciones | Tablas principales |
|---|---|---|---|
| 1 | `01_GROUP_FOUNDATION.sql` | 1–5 | profiles, subscriptions, usage_events, courses, students, style_profiles, documents, rubrics, student_memories |
| 2 | `02_GROUP_CORE_PRODUCT.sql` | 6–10 | messages, fix usage RLS, pseudonymize students, evaluations, submissions, gradebook |
| 3 | `03_GROUP_EVALUATIONS_TRACKING.sql` | 11–15 | system_events, alerts, teacher_tasks, messages links, weekly_summaries |
| 4 | `04_GROUP_CONTENT_SUPPORT.sql` | 16–21 | **set_updated_at()** ← CRÍTICO, question_bank_items, teaching_resources, reinforcement_suggestions, quality_checks, institutional_documents, admin_users, user_navigation_preferences |
| 5 | `05_GROUP_ADMIN_NAV_CREDITS.sql` | 22–27 | drop legacy tables, quality_checks expires_at, monthly_usage_summaries, MP subscriptions, AI credits (8 tablas), RPCs |

---

## Instrucciones de ejecución

1. Abrir Supabase Dashboard → proyecto `giasausvuiyuygmiriyn`
2. Ir a **SQL Editor** → New query
3. Copiar TODO el contenido del archivo de grupo correspondiente
4. Pegar en el editor
5. Clic en **Run** (o Cmd+Enter / Ctrl+Enter)
6. Esperar confirmación verde: `Success. No rows returned` o similar
7. Reportar resultado antes de continuar con el siguiente grupo

---

## Qué hacer si un grupo falla

- **NO continuar** al siguiente grupo si el actual falla
- Copiar el mensaje de error completo
- Reportar: nombre del grupo, mensaje de error, línea aproximada si visible
- El error suele indicar qué tabla o función causó el problema
- Dependencia más crítica: **Grupo 4 debe ejecutarse completo** antes del Grupo 5, porque `set_updated_at()` se define en el Grupo 4 y es requerida por las tablas de créditos del Grupo 5

---

## Dependencia crítica: set_updated_at()

La función `public.set_updated_at()` se define en la primera migración del **Grupo 4** (`20260503000000_question_bank_resources.sql`).

Las siguientes migraciones de ese mismo grupo la reutilizan:
- `20260504000000_reinforcement_suggestions.sql`
- `20260505000000_quality_checks.sql`
- `20260506000000_institutional_documents.sql`
- `20260507000000_admin_access.sql`
- `20260507130000_user_navigation_preferences.sql`

Y también el **Grupo 5** completo (todas las tablas de créditos).

Si el Grupo 4 no se aplica antes del Grupo 5, el Grupo 5 fallará con `function set_updated_at() does not exist`.

---

## Verificación final

Después de aplicar los 5 grupos, ejecutar el archivo `06_VERIFY_STAGING.sql` para confirmar que:
- Tablas clave existen
- RLS está activo
- Productos de recarga tienen los precios correctos
- RPC `profea_plan_monthly_credits` retorna valores correctos

---

## Rollback

Si necesitas revertir solo los feature flags, ver `07_ROLLBACK_FLAGS_ONLY.md`.  
Las migraciones aplicadas NO necesitan revertirse para un rollback de emergencia.
