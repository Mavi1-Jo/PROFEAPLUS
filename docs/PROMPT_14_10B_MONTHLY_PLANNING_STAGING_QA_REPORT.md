# PROMPT 14.10B — Migración STAGING y QA Planificación Mensual

**Fecha:** 2026-05-23  
**Estado:** COMPLETADO ✅  
**STAGING proyecto:** `giasausvuiyuygmiriyn`  
**PRODUCCIÓN proyecto:** `pajhtlpltxbaobkuxajm` — NO TOCADO  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo

Aplicar la migración `20260523000000_monthly_planning.sql` SOLO en STAGING, verificar RLS/tablas/catálogo, desplegar Preview en Vercel, y entregar checklist QA para prueba manual.

---

## 2. Resolución del problema de migración

STAGING tenía el schema aplicado manualmente pero cero entradas en la tabla de tracking de migraciones de Supabase. Al ejecutar `supabase db push --linked`, fallaba en la primera migración porque `profiles` ya existía.

**Solución:** Usar `supabase db query --linked --file` para ejecutar directamente solo la migración nueva sin pasar por el tracking:

```bash
set -a && source .env.local && set +a
npx supabase db query --linked --file supabase/migrations/20260523000000_monthly_planning.sql
```

Resultado: `rows: []` sin errores — migración aplicada correctamente.

---

## 3. Verificaciones STAGING post-migración

### 3.1 Tablas

| Tabla | Existe |
|---|---|
| `monthly_plans` | ✅ |
| `monthly_plan_documents` | ✅ |
| `monthly_plan_weeks` | ✅ |
| `monthly_plan_materials` | ✅ |

### 3.2 RLS

| Tabla | `relrowsecurity` |
|---|---|
| `monthly_plans` | ✅ `true` |
| `monthly_plan_documents` | ✅ `true` |
| `monthly_plan_weeks` | ✅ `true` |
| `monthly_plan_materials` | ✅ `true` |

### 3.3 Políticas

| Tabla | Política | Cmd |
|---|---|---|
| `monthly_plans` | Users can manage own monthly plans | ALL |
| `monthly_plan_documents` | Users can manage own monthly plan documents | ALL |
| `monthly_plan_weeks` | Users can manage own monthly plan weeks | ALL |
| `monthly_plan_materials` | Users can manage own monthly plan materials | ALL |

Todas las políticas usan `auth.uid() = user_id` — acceso solo al propietario.

### 3.4 Catálogo IA (`ai_operation_catalog`)

| `operation_type` | `credits_estimate` | `has_ahorro_mode` | `active` |
|---|---|---|---|
| `monthly_planning_adjust_material` | 300 | ✅ | ✅ |
| `monthly_planning_analyze_document` | 250 | ✅ | ✅ |
| `monthly_planning_generate_month_4w` | 5800 | ✅ | ✅ |
| `monthly_planning_generate_month_5w` | 7200 | ✅ | ✅ |
| `monthly_planning_generate_week_materials` | 1600 | ✅ | ✅ |
| `monthly_planning_generate_week_plan` | 900 | ✅ | ✅ |
| `monthly_planning_image_pack_month` | 3500 | ❌ | ✅ |
| `monthly_planning_image_pack_week` | 900 | ❌ | ✅ |

---

## 4. Deploy Vercel Preview

**URL Preview:** `https://profeaplus-f6vo4m1fi-mavi-innovaitions-projects.vercel.app`  
**Build:** ✅ — 49 páginas generadas  
**TypeScript:** ✅ compilado sin errores  
**`/app/planificacion-mensual/[id]`:** ✅ presente (dynamic route `ƒ`)

---

## 5. Checklist QA — Prueba manual en Preview

Probar con cuenta en STAGING (proyecto `giasausvuiyuygmiriyn`).

### 5.1 Creación y flujo base

- [ ] Crear nueva planificación mensual desde `/app/planificacion-mensual`
- [ ] Agregar documento base (pegar texto)
- [ ] Generar mapa IA (4 o 5 semanas según configuración del plan)
- [ ] Verificar que las semanas aparecen con estado `proposed`

### 5.2 Aprobación y edición de semanas

- [ ] Editar inline una semana (label, objetivos, contenidos, actividades, notas)
- [ ] Aprobar una semana — badge cambia a `Aprobada` (verde)
- [ ] Verificar que semana aprobada muestra footer "Semana aprobada por el docente"
- [ ] Intentar editar semana en estado `generating` — botón no debe aparecer

### 5.3 Generación de materiales

- [ ] Con semana aprobada, generar paquete de materiales
- [ ] Verificar que semana avanza a `generating` → `generated`
- [ ] Verificar que materiales aparecen listados en el card
- [ ] Expandir material para ver contenido completo
- [ ] Copiar material al portapapeles
- [ ] Aprobar un material
- [ ] Archivar un material — debe aparecer atenuado

### 5.4 Ajuste IA de materiales (PROMPT 14.9)

- [ ] En un material generado, abrir panel "Ajustar con IA"
- [ ] Escribir instrucción (≥10 chars, ≤1500 chars)
- [ ] Verificar contador semáforo: normal → ámbar (>85%) → rojo (>1500)
- [ ] Generar ajuste — aparece nueva versión con `adjustment_used: true`
- [ ] Verificar que el material original sigue intacto
- [ ] Intentar ajustar material archivado — no debe aparecer el botón

### 5.5 Seguimiento del plan (PROMPT 14.10)

- [ ] Con semana en estado `generated`, ver botón "Marcar en uso" en footer
- [ ] Marcar semana como "en uso" — estado cambia a `in_use`, toast de confirmación
- [ ] Con semana `in_use`, ver botón "Marcar como completada"
- [ ] Marcar semana como completada — estado cambia a `completed`, footer muestra "Semana completada" en verde
- [ ] Verificar que materiales SIGUEN visibles en estados `in_use` y `completed`
- [ ] Intentar hacer `generated → completed` directo — no debe funcionar (transición inválida)

### 5.6 Resumen de avance (`MonthlyPlanProgressSummary`)

- [ ] Verificar que aparece el bloque de métricas arriba del mapa (si hay semanas)
- [ ] Verificar métricas correctas: Propuestas, Aprobadas, Con materiales, En uso, Completadas
- [ ] Barra de progreso avanza al completar semanas
- [ ] Texto dinámico cambia según estado del mes
- [ ] Badge de porcentaje completado aparece solo cuando `completedCount > 0`
- [ ] Métricas de materiales en pie de bloque (total generados + aprobados)

### 5.7 Filtro por estado

- [ ] Con semanas en múltiples estados, aparecen botones de filtro
- [ ] Filtrar por "En uso" — solo muestra semanas `in_use`
- [ ] Filtrar por "Completadas" — solo muestra semanas `completed`
- [ ] Estado vacío al filtrar: "No hay semanas en este estado."
- [ ] Con un solo estado, filtros NO se muestran (menos de 2 opciones distintas)

### 5.8 Seguridad

- [ ] Con sesión de usuario A, intentar acceder al plan de usuario B por URL directa → error "Planificación no disponible"
- [ ] Confirmar que IDs técnicos no aparecen en UI visible

### 5.9 Regresión general

- [ ] Resto de módulos cargan sin errores: `/app/cursos`, `/app/evaluaciones`, `/app/informes`
- [ ] Sidebar y navegación funcionan correctamente

---

## 6. Qué NO se aplicó a producción

- La migración `20260523000000_monthly_planning.sql` aplica SOLO a STAGING.
- Producción (`pajhtlpltxbaobkuxajm`) no fue tocada en ningún momento.
- El deploy de Vercel fue **Preview** (sin `--prod`).

---

## 7. Próximo paso recomendado

**PROMPT 14.11** — Exportación de materiales: generar DOCX o PDF de un material aprobado para descarga directa por el docente.

Alternativamente: aprobar QA de PROMPT 14.10B y hacer deploy a producción con `npx vercel --prod`.
