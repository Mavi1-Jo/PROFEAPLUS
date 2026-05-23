# PROMPT 14.0 — Planificación mensual: diseño maestro y auditoría

**Fecha:** 2026-05-23  
**Estado:** DISEÑO — sin código funcional, sin migraciones, sin push  
**Autor:** Auditoría automatizada + diseño senior

---

## 1. Resumen ejecutivo

Se propone añadir **"Planificación mensual"** como una de las secciones de mayor valor de Profe A+. La sección permite al docente subir un documento curricular (temario, OA, pauta UTP, etc.) y recibir una planificación mensual estructurada semana por semana, con aprobación gradual y generación selectiva de materiales por semana.

El módulo se diseña con una **matriz de créditos inteligente** que cumple todas las reglas de negocio:
- Mes estándar 4 semanas ≤ 5.800 cr (≈ Plan Avanza de 6.000).
- Mes completo 4 semanas ≤ 10.500 cr (≤ Plan Potencia de 15.000).
- Imágenes IA como pack separado opcional.
- Análisis del documento = operación barata (250 cr).
- Generación por semana habilitada para Plan Aula (900 cr/semana plan).

La infraestructura existente (créditos IA, exportación DOCX, RLS multi-tenant, catálogo de operaciones) es reutilizable al 100%. Solo se necesitan nuevas tablas, nuevas entradas en el catálogo y nuevos componentes.

---

## 2. Evaluación de la idea

### ¿Es viable técnicamente?
**Sí, con alta confianza.** La infraestructura de créditos, la exportación DOCX, el patrón de server actions, el motor IA y el RLS ya están validados en producción. El nuevo módulo sigue los mismos patrones.

### ¿Es viable pedagógicamente?
**Sí.** El modelo de "mapa → aprobación → generación selectiva" protege al docente de gastar créditos en material que no usará. La lógica de aprobación semana por semana es pedagógicamente correcta (el docente conserva el control).

### ¿Es viable comercialmente?
**Sí.** La planificación mensual es uno de los dolores más claros de los docentes chilenos. Es el caso de uso que convierte usuarios Free a Aula/Avanza. Debe ser la función "estandarte" de Profe A+.

### ¿Cuál es el nombre de sección recomendado?

| Candidato | Evaluación |
|-----------|-----------|
| **Planificación mensual** ✅ | Claro, directo, docente lo entiende de inmediato |
| Planificar mi mes | Demasiado informal |
| Plan mensual de clases | Redundante ("plan mensual") |
| Planificación de clases | Ambiguo (¿semanal? ¿diaria?) |
| Mes de clases | Demasiado vago |

**Recomendación: "Planificación mensual"**

**Ruta:** `/app/planificacion-mensual`

---

## 3. Navegación recomendada

### Sidebar desktop (`app-sidebar.tsx`) y mobile (`mobile-nav-drawer.tsx`)

**Opción A (recomendada): Nuevo grupo propio**

```
Planificación          [nuevo grupo]
  └── Planificación mensual  →  /app/planificacion-mensual
```

Razón: es una sección lo suficientemente importante para tener grupo propio. En el futuro puede incluir "Planificación semanal", "Planificación anual", etc.

**Opción B (alternativa): Bajo "Materiales"**

```
Materiales
  ├── Recursos pedagógicos
  ├── Documentos escolares
  └── Planificación mensual   ← nuevo ítem
```

Razón: más conservadora, no fragmenta el sidebar. Pero diluye el valor de la función.

**Decisión:** Opción A. "Planificación mensual" merece visibilidad propia.

**Ícono:** `CalendarDays` o `LayoutList` de lucide-react (no usado actualmente en el sidebar).

**Posición en el sidebar:** Después del grupo "Seguimiento" y antes de "Materiales", ya que planificar precede a generar materiales específicos.

---

## 4. UX propuesta paso a paso

El flujo es un **wizard multi-paso** (similar al Report Wizard existente) con persistencia en BD entre pasos.

### PASO 1 — Crear planificación
Formulario con:
- Asignatura *
- Curso / Nivel *
- País (default: Chile)
- Mes objetivo (mes + año)
- Cantidad de semanas (4 o 5)
- Horas/clases por semana (select: 1–10)
- Objetivo general del mes
- Enfoque inclusivo (toggle, opcional)
- Estilo de trabajo (select: trabajo individual / grupal / mixto / proyecto)

**Acción:** Guardar como `monthly_plans` con status `draft`. No consume créditos.

### PASO 2 — Documento curricular
- Textarea grande: pegar texto del documento (OA, temario, pauta UTP, etc.)
- Nombre descriptivo del documento (ej: "OA Matemática 5° Básico — MINEDUC 2024")
- Tipo de documento (select): OA/Currículo, Temario, Pauta UTP, Planificación institucional, Programa de estudio, Otro
- Opción: "No tengo documento — generar desde cero" (la IA usa los datos del paso 1 como referencia)

**MVP:** solo texto pegado. Fase 2: upload de archivo PDF/DOCX.

**Sugerencia IA (sin implementar en 14.1):** Si el docente indica país=Chile + asignatura + nivel, el sistema puede sugerir qué documento buscar (ej: "Busca el OA de Ciencias Naturales 5° en el sitio del MINEDUC"). La IA no descarga ni busca el documento; solo orienta al docente.

### PASO 3 — Analizar documento y proponer mapa mensual
Botón "Analizar y proponer mapa" → consume `monthly_planning_analyze_document` (250 cr standard).

La IA retorna una propuesta de mapa mensual:
```
Semana 1: [título] — [objetivos clave] — [contenidos]
Semana 2: [título] — [objetivos clave] — [contenidos]
...
```

El docente ve el mapa completo antes de generar materiales.

### PASO 4 — Revisión semana a semana
Para cada semana:
- Estado: Propuesta / Aprobada / Editada / Pendiente
- El docente puede editar libremente el título, objetivos, contenidos
- Botón "Aprobar semana X"
- Botón "Editar semana X"
- Las semanas no aprobadas quedan en estado `proposed` (pueden aprobarse después)

### PASO 5 — Seleccionar semanas a generar
Checkboxes por semana:
- ☑ Semana 1 (Aprobada) — Generar
- ☑ Semana 2 (Aprobada) — Generar
- ☐ Semana 3 (Pendiente) — No generar aún
- ☑ Semana 4 (Aprobada) — Generar

### PASO 6 — Seleccionar modo y confirmar costo
- Selector Ahorro / Estándar / Completo
- Estimate box con costo total por semanas seleccionadas
- Desglose opcional: "X semanas × Y cr = Z cr"
- Preferencia "Confirmar antes de generar"
- Botón "Generar semanas seleccionadas"

### PASO 7 — Generación y progreso
- Spinner + logs de progreso (similar a Report Wizard)
- Generación semana a semana (no todo en paralelo)
- Créditos se confirman solo cuando termina exitosamente

### PASO 8 — Ver y editar materiales
- Por semana generada: lista de materiales (planificación, guía, test, etc.)
- El docente puede editar cada material directamente en el textarea
- Botón "Exportar semana" → DOCX
- Botón "Marcar como usada"
- Estado de la semana → `in_use` → `completed`

### PASO 9 — Seguimiento mensual
- Vista de tablero con las 4–5 semanas y su estado
- Métricas de avance
- Materiales generados vs pendientes
- Créditos consumidos en esta planificación
- Botón "Generar semanas pendientes"
- Botón "Nuevo mes" (copia la estructura o parte desde cero)

---

## 5. Modelo de datos recomendado

### Tabla `monthly_plans`
```sql
create table public.monthly_plans (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  course_id       uuid references public.courses(id) on delete set null,
  subject         text not null,
  level           text,
  country         text not null default 'CL',
  month_year      text not null,              -- "2026-06" (YYYY-MM)
  weeks_count     smallint not null default 4 check (weeks_count between 1 and 5),
  hours_per_week  smallint,
  general_objective text,
  teaching_style  text,                       -- 'individual','group','mixed','project'
  inclusive_focus boolean not null default false,
  credit_mode     text not null default 'standard',
  status          text not null default 'draft',
  -- draft | map_proposed | in_progress | completed | archived
  expires_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
```

### Tabla `monthly_plan_documents`
```sql
create table public.monthly_plan_documents (
  id              uuid primary key default gen_random_uuid(),
  plan_id         uuid not null references public.monthly_plans(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  document_name   text not null,
  document_type   text,  -- 'oa_curriculum','temario','pauta_utp','planificacion','programa','otro'
  content_text    text,  -- texto pegado por el docente (limite: ~8000 chars)
  file_url        text,  -- URL en Supabase Storage (fase 2)
  created_at      timestamptz not null default now()
);
```

### Tabla `monthly_plan_weeks`
```sql
create table public.monthly_plan_weeks (
  id              uuid primary key default gen_random_uuid(),
  plan_id         uuid not null references public.monthly_plans(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  week_number     smallint not null check (week_number between 1 and 5),
  week_label      text,                         -- "Semana 1: Fracciones"
  status          text not null default 'proposed',
  -- proposed | approved | generating | generated | in_use | completed | archived
  proposed_objectives text,
  proposed_content    text,
  proposed_activities text,
  teacher_notes       text,
  approved_at         timestamptz,
  generated_at        timestamptz,
  expires_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (plan_id, week_number)
);
```

### Tabla `monthly_plan_materials`
```sql
create table public.monthly_plan_materials (
  id              uuid primary key default gen_random_uuid(),
  week_id         uuid not null references public.monthly_plan_weeks(id) on delete cascade,
  plan_id         uuid not null references public.monthly_plans(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  material_type   text not null,
  -- 'week_plan','objectives','activities','guide','test','rubric',
  -- 'reinforcement','teacher_checklist','parent_message','differentiated'
  title           text,
  content_text    text,   -- Markdown, límite plan: ~8000 chars
  status          text not null default 'draft',  -- draft | approved | archived
  adjustment_used boolean not null default false,  -- ajuste menor incluido usado
  expires_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
```

### RLS (patrón uniforme del proyecto)
```sql
-- Cada tabla: enable RLS + policy "usuarios ven solo sus propios registros"
alter table public.monthly_plans enable row level security;
create policy "Users see own monthly plans"
  on public.monthly_plans for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
-- Mismo patrón para las 3 tablas restantes
```

### Índices
```sql
create index on public.monthly_plans (user_id, created_at desc);
create index on public.monthly_plan_weeks (plan_id, week_number);
create index on public.monthly_plan_materials (week_id, material_type);
create index on public.monthly_plans (user_id, expires_at);
```

---

## 6. Relación con documentos subidos

El documento curricular es la "fuente de verdad" que guía a la IA. Flujo de datos:

```
[Texto pegado por docente]
        ↓
monthly_plan_documents.content_text
        ↓
[prompt: analizar + proponer mapa]
        ↓
monthly_plan_weeks (propuesta de mapa)
        ↓
[docente aprueba/edita cada semana]
        ↓
[prompt: generar materiales por semana]
        ↓
monthly_plan_materials (materiales finales)
```

**MVP (PROMPT 14.1–14.5):** Solo texto pegado. El docente copia y pega su documento curricular.

**Fase 2 (futura):** Upload de PDF/DOCX vía Supabase Storage.
- Bucket privado: `monthly-plan-docs`
- RLS: solo el `user_id` propietario puede acceder
- Extracción de texto: servidor lee el binario y extrae texto plano antes de pasarlo a la IA
- Tamaño máximo sugerido: 5 MB
- Tipos permitidos: .txt, .md, .pdf, .docx

**Límite de texto del documento para la IA:** 8.000 caracteres (similar a `institutionalDocumentContent: 10_000`). Si el documento es muy largo, se trunca con aviso visible.

**Sugerencia curricular (Fase 3 — sin implementar ahora):**
La IA puede orientar al docente diciéndole qué documento necesita según país/asignatura/nivel, pero NO descarga ni accede a ninguna URL. El docente valida y sube el archivo correcto.

---

## 7. Motor IA propuesto

### Arquitectura

**Operación 1 — Análisis y mapa (`monthly_planning_analyze_document`)**
- Modelo: `GEMINI_FLASH_MODEL` (igual que el resto)
- Input: datos del plan (asignatura, nivel, mes, semanas, objetivo) + texto del documento
- Output: JSON estructurado con el mapa de semanas (objetivos, contenidos, actividades sugeridas)
- No usa LangGraph (es una sola llamada directa, sin agentes)
- Guarda resultado en `monthly_plan_weeks` (status: `proposed`)

**Operación 2 — Generación semanal (`monthly_planning_generate_week_plan` y `monthly_planning_generate_week_materials`)**
- Modelo: `GEMINI_FLASH_MODEL`
- Input: datos de la semana aprobada + contexto del plan + estilo docente + modo
- Output: Markdown estructurado con todos los materiales del modo
- Guarda resultado en `monthly_plan_materials` por tipo
- Se ejecuta semana por semana (no todo en paralelo para evitar timeout)

**Generación bundled (`monthly_planning_generate_month_4w/5w`)**
- Genera todas las semanas aprobadas en un solo llamado (más económico)
- Prompt único que produce todo el mes en un bloque Markdown estructurado
- Parser separa el resultado por semana y material_type
- Costo = precio bundled (más barato que N×semana individual)

### Modos por material

| Material | Ahorro | Estándar | Completo |
|----------|--------|----------|---------|
| Plan semanal | ✅ breve | ✅ completo | ✅ detallado clase-a-clase |
| Objetivos y contenidos | ✅ | ✅ | ✅ |
| Actividades | básicas | inicio/desarrollo/cierre | + diferenciadas |
| Guía imprimible | ❌ | ✅ básica | ✅ extensa |
| Test breve | 5 preguntas | 8 preguntas | 12 preguntas + pauta |
| Rúbrica | ❌ | ❌ | ✅ |
| Material reforzamiento | ❌ | ❌ | ✅ |
| Checklist docente | ✅ | ✅ | ✅ |
| Adecuaciones pedagógicas | ❌ | ✅ generales | ✅ específicas |
| Revisión pedagógica automática | ❌ | ❌ | ✅ |
| Prompts/briefs para ilustraciones | ❌ | ✅ (texto) | ✅ (texto) |
| Imágenes IA reales | ❌ | ❌ (pack opcional) | ❌ (pack opcional) |

---

## 8. Modos Ahorro / Estándar / Completo

Los tooltips de cada modo deben aparecer junto al selector (ícono `?` con `title` o `Tooltip` de Radix):

**Ahorro:**
> "Planificación clara y breve. Usa menos créditos. Ideal para organizar la semana sin generar todos los materiales."

**Estándar (recomendado — badge "rec."):**
> "Equilibrio recomendado. Incluye planificación, guía, test breve y estructura para presentación."

**Completo:**
> "Paquete avanzado con más detalle, evaluación con rúbrica, refuerzo, diferenciación y revisión pedagógica. Usa más créditos."

El selector usa el componente `AiCreditModeSelector` existente, con `hasAhorroMode` y `hasCompletoMode` cargados desde el catálogo de operaciones.

---

## 9. Créditos IA sugeridos

### Matriz recomendada (compatible con reglas de negocio)

La matriz del prompt es correcta. La adopto con ajuste menor en la notación para alinearse con el catálogo:

| operation_type | Ahorro (cr) | Estándar (cr) | Completo (cr) |
|---|---:|---:|---:|
| `monthly_planning_analyze_document` | 150 | 250 | 450 |
| `monthly_planning_generate_week_plan` | 450 | 900 | 1.600 |
| `monthly_planning_generate_week_materials` | 900 | 1.600 | 2.800 |
| `monthly_planning_generate_month_4w` | 3.200 | 5.800 | 10.500 |
| `monthly_planning_generate_month_5w` | 4.000 | 7.200 | 12.500 |
| `monthly_planning_image_pack_week` | N/D | 900 | 2.000 |
| `monthly_planning_image_pack_month` | N/D | 3.500 | 6.500 |

### Validación contra reglas de negocio

| Regla | Verificación |
|-------|-------------|
| Mapa mensual barato | `analyze_document` = 250 cr ✅ |
| 1 semana posible para Aula (2.000 cr) | `week_plan` standard = 900 cr ✅ |
| Mes ahorro posible para Avanza (6.000 cr) | `month_4w_ahorro` = 3.200 cr ✅ |
| Mes estándar cerca de Avanza | `month_4w_std` = 5.800 cr (97% de Avanza) ✅ |
| Mes estándar cómodo para Potencia | 5.800 / 15.000 = 38,7% ✅ |
| Mes completo en Potencia | `month_4w_completo` = 10.500 / 15.000 = 70% ✅ |
| Imágenes separadas | `image_pack_*` es operación opcional ✅ |
| Free no puede hacer mes completo | Free = 100 cr, mínimo análisis = 150 cr ✅ |
| Free solo puede hacer demo limitada | 100 cr alcanza para ver UI, no generar mes ✅ |

### Relación con catálogo existente (future: true)

El catálogo actual tiene entradas de planificación marcadas como `future:true`:
- `generate_weekly_plan` (265 cr standard)
- `generate_monthly_map` (525 cr standard)
- `generate_monthly_full_package` (4.500 cr standard)

**Decisión:** Estas entradas se conservan como están (nunca se usaron en código). Las nuevas entradas de `monthly_planning_*` son más granulares y específicas al nuevo módulo. No hay conflicto.

---

## 10. Relación con planes Free / Aula / Avanza / Potencia

| Plan | Créditos/mes | Qué permite en Planificación mensual |
|------|---:|---|
| **Free** | 100 (trial) | Ver la UI, rellenar el formulario, NO analizar ni generar. Mensaje CTA para subir de plan. |
| **Aula** | 2.000 | Análisis de documento (250) + 1 semana plan standard (900) = 1.150 cr → sobran 850. O 2 semanas ahorro plan (900). No alcanza para mes completo. |
| **Avanza** | 6.000 | Mes ahorro 4w (3.200) con análisis incluido ✅. O casi mes estándar (5.800+250=6.050 → ligeramente ajustado con recarga). Ideal para 1 mes estándar sin imágenes. |
| **Potencia** | 15.000 | Mes completo 4w (10.500) + análisis (450) = 10.950 ✅. Sobran ~4.000 para otras funciones del mes. O mes 5w completo (12.500+450=12.950) ✅. |

**CTA por plan en la UI:**
- Free: "Para generar tu planificación, activa un plan."
- Aula: "Puedes generar semanas individuales. Para planificar el mes completo, pasa a Avanza."
- Avanza: "Puedes planificar un mes completo en modo Ahorro o Estándar."
- Potencia: "Acceso completo a todos los modos de planificación."

---

## 11. Estrategia "sale a la primera"

### Flujo de protección de créditos

```
[Analizar documento — barato]
         ↓ resultado
[Mapa mensual propuesto — visible gratis antes de generar materiales]
         ↓ revisión docente (sin costo)
[Aprobar/editar semanas — gratis]
         ↓ selección
[Estimar costo — visible antes de confirmar]
         ↓ confirmación
[Generar materiales — aquí se cobran créditos]
         ↓ resultado
[Vista previa del material generado]
         ↓ ¿ok?
[1 ajuste menor incluido por semana generada]
```

### Política de ajuste menor incluido

- **1 ajuste menor por semana generada:** si el material tiene un error de formato, inconsistencia leve o frase poco clara, el docente puede solicitar corrección sin costo adicional.
- **Ajuste mayor:** si el docente cambia las instrucciones sustancialmente (nuevo objetivo, nuevo nivel), consume créditos del siguiente escalón.
- **Regeneración completa:** consume créditos completos.
- **Error del sistema (timeout, falla IA, etc.):** no cobra créditos (el mecanismo de reserva/refund existente cubre esto automáticamente).

**Implementación:** campo `adjustment_used boolean` en `monthly_plan_materials`. Si `false`, la primera corrección es gratis; si `true`, se cobra.

### Vista previa estructural antes de generar (propuesta)

Antes de cobrar por generación de materiales, mostrar al docente:
- Qué materiales se generarán (lista según modo)
- Costo estimado total
- Botón "Ver ejemplo de Semana 1" → muestra un ejemplo genérico sin consumir créditos

---

## 12. Retención y almacenamiento

### Política de expiración recomendada

| Material | Free | Aula | Avanza | Potencia |
|----------|------|------|--------|---------|
| Plan mensual (texto) | 30 días | 6 meses | 12 meses | 24 meses |
| Materiales generados (texto) | 30 días | 6 meses | 12 meses | 24 meses |
| Exportaciones DOCX/PDF | 15 días | 3 meses | 6 meses | 12 meses |
| Imágenes IA (pack opcional) | 7 días | 30 días | 90 días | 180 días |
| Documentos subidos por docente | 7 días | 60 días | 6 meses | 12 meses |

### Implementación

- `expires_at` en `monthly_plans`, `monthly_plan_weeks` y `monthly_plan_materials`.
- El job de `data-retention.ts` existente se extiende para limpiar planificaciones vencidas.
- Aviso al docente 7 días antes de expiración (toast o email futuro).
- Botón "Exportar antes de que expire" prominente.
- Opción "Guardar en biblioteca" (marca como favorito → extiende retención o hace permanente para planes pagados).

### Límites de almacenamiento de texto

| Campo | Límite |
|-------|--------|
| `monthly_plan_documents.content_text` | 8.000 chars |
| `monthly_plan_weeks.proposed_*` (cada campo) | 2.000 chars |
| `monthly_plan_materials.content_text` | 10.000 chars |

Se añadirán en `src/lib/data-limits.ts` como constantes nuevas.

---

## 13. Seguimiento mensual

### Vista recomendada: Cards semanales con estado + métricas

```
┌─────────────────────────────────────┐
│ Planificación Junio 2026 — Matemática 5°B
│ ██████░░░░ 3/4 semanas aprobadas   │
│                                     │
│ S1 ✅ Generada    [Ver materiales]  │
│ S2 ✅ Generada    [Ver materiales]  │
│ S3 ✅ Aprobada    [Generar ahora]   │
│ S4 ⏳ Pendiente   [Revisar]         │
│                                     │
│ Créditos usados: 1.400 / 5.800 est. │
│ Materiales: 12 creados, 3 pendientes│
│ Exportaciones: 2                    │
└─────────────────────────────────────┘
```

### Estados de semana

| Estado | Descripción | Color |
|--------|-------------|-------|
| `proposed` | Mapa propuesto por IA, sin revisar | Gris |
| `approved` | Aprobada por el docente, lista para generar | Azul |
| `generating` | En proceso de generación | Amarillo animado |
| `generated` | Materiales generados, listos para revisar | Verde |
| `in_use` | El docente marcó que la está usando | Verde oscuro |
| `completed` | Semana finalizada | Verde con check |
| `archived` | Archivada | Gris claro |

### Métricas del tablero

- Semanas planificadas / aprobadas / generadas / en uso / completadas
- Materiales creados (por tipo)
- Créditos usados en esta planificación
- Ajustes menores disponibles
- Clases cubiertas (semanas × horas_por_semana)
- Exportaciones realizadas
- Días hasta expiración

---

## 14. Exportaciones

### Conexión con infraestructura existente

La función `markdownToDocxParagraphs()` de `src/lib/export/document-export.ts` ya convierte Markdown estructurado a DOCX. Se puede reutilizar directamente.

### Tipos de exportación por fase

**MVP (PROMPT 14.8–14.9):**
- DOCX por semana: plan semanal + materiales de la semana en un documento
- DOCX por mes: todas las semanas aprobadas/generadas en un documento

**Fase 2 (futuro):**
- PDF (usando print window como en report-wizard)
- Guías imprimibles por semana
- Tests separados (formato pregunta-respuesta)
- Exportar solo un material específico (ej: solo la rúbrica)

### Arquitectura de exportación

```
/api/exports/monthly-plan/[planId]/route.ts    (mes completo)
/api/exports/monthly-plan/week/[weekId]/route.ts (semana individual)
```

Sigue el mismo patrón de `/api/exports/institutional-document/[id]/route.ts` existente.

---

## 15. Riesgos técnicos

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|-------------|---------|-----------|
| Timeout en generación de mes completo (todas las semanas juntas) | Alta | Alto | Generar semana por semana en streaming; timeout por semana, no por mes |
| Texto del documento muy largo (>8000 chars) | Alta | Medio | Truncar con aviso usando `limitTextWithInfo()` existente |
| Costo real de IA > estimado del catálogo | Media | Medio | Usar el sistema de reserva/commit existente; el catálogo tiene margen con `credits_max > credits_estimate` |
| File upload de PDF binario complejo | Alta | Bajo (MVP evita esto) | MVP = solo texto pegado. File upload en fase 2 |
| Concurrencia: docente genera mismo mes dos veces | Baja | Bajo | Deshabilitar botón durante generación; lock optimista en BD |
| Parser de Markdown del output IA falla | Media | Medio | Output IA debe seguir un esquema estricto con separadores (---SEMANA1---); parser robusto |
| Job de retención borra planificación activa | Baja | Alto | Verificar `status not in ('completed','archived')` antes de borrar; solo borrar vencidos |

---

## 16. Riesgos pedagógicos

| Riesgo | Mitigación |
|--------|-----------|
| La IA genera material genérico sin relación al documento | Prompt incluye el texto del documento completo (dentro del límite); si no hay documento, usar solo datos del formulario |
| El mapa propuesto no calza con el currículo real | El docente revisa y edita el mapa antes de generar materiales. El material es un borrador. |
| Adecuaciones pedagógicas pueden parecer diagnósticas | Instrucción en prompt: "Sugerir estrategias de apoyo sin diagnósticos clínicos ni etiquetas. Usar lenguaje inclusivo y descriptivo." |
| Docente depende de la IA sin revisar el material | UI hace explícito que todo es borrador y debe ser validado por el docente |
| Material de Modo Ahorro se percibe como "pobre" | El nombre debe reforzar "práctica", no "incompleta". Tooltip bien redactado. |
| Planificación no se adapta a contexto específico del curso | Formulario incluye campo "Objetivo general del mes" y "Contexto adicional" para guiar a la IA |

---

## 17. Seguridad y RLS

### Patrón RLS (consistente con todo el proyecto)

```sql
-- Política uniforme para las 4 tablas nuevas
create policy "Users see own records"
  on public.[tabla] for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### Consideraciones adicionales

- **Documentos curriculares:** no contienen datos de estudiantes identificables (son curriculares, no personales). Sin embargo, el bucket de Storage debe ser privado (policy `user_id` en nombre del path).
- **Créditos:** todo pasa por `runWithAiCredits()` con reserva/commit. Balance check en backend, no en frontend.
- **Export routes:** autenticación verificada en cada API route (patrón igual al existente).
- **No datos sensibles en logs:** el contenido del documento curricular no debe logearse completo.

---

## 18. Fases de implementación

| Prompt | Nombre | Objetivo | Dependencias | Riesgo |
|--------|--------|----------|-------------|--------|
| **14.1** | DB migration | Crear 4 tablas nuevas + RLS + índices. Actualizar catálogo AI operations (7 entradas nuevas). Agregar límites en `data-limits.ts`. | — | Bajo |
| **14.2** | Server actions base | CRUD de `monthly_plans`. CRUD de `monthly_plan_documents`. CRUD de `monthly_plan_weeks`. Tipos TypeScript. | 14.1 | Bajo |
| **14.3** | Server action — analizar | `analyzeDocumentAndProposePlan()` con `runWithAiCredits(monthly_planning_analyze_document)`. Prompt estructurado. Parser de output JSON. | 14.2 | Medio |
| **14.4** | UI — wizard pasos 1 y 2 | Página `/app/planificacion-mensual`. Lista de planificaciones. Wizard: Step 1 (formulario) + Step 2 (documento). | 14.2 | Bajo |
| **14.5** | UI — análisis y mapa | Step 3: botón analizar, spinner, vista de mapa propuesto. Step 4: revisión semana por semana, aprobación, edición. | 14.3, 14.4 | Medio |
| **14.6** | Server action — generar semana | `generateWeekPlan()` y `generateWeekMaterials()` con créditos. Generación por semana seleccionada. | 14.3 | Medio |
| **14.7** | UI — selección y generación | Step 5: selector de semanas. Step 6: modo + confirm. Step 7: progreso streaming. | 14.5, 14.6 | Medio |
| **14.8** | UI — materiales | Step 8: vista de materiales por semana. Edición en textarea. Estado. Ajuste menor. | 14.7 | Bajo |
| **14.9** | Exportaciones y seguimiento | Step 9: dashboard kanban. Métricas. DOCX export por semana y por mes. | 14.8 | Bajo |
| **14.10** | QA + navegación + retención | Navegación sidebar. Job de retención extendido. QA global. Lint/tsc/build. | Todos | Bajo |

---

## 19. Prompt plan 14.1–14.10

### PROMPT 14.1 — Migración de base de datos y catálogo
- Crear `supabase/migrations/20260523000000_monthly_planning.sql`
- 4 tablas: `monthly_plans`, `monthly_plan_documents`, `monthly_plan_weeks`, `monthly_plan_materials`
- RLS para cada tabla (patrón uniforme)
- Índices
- 7 nuevas entradas en `ai_operation_catalog`
- Actualizar `src/lib/data-limits.ts` con límites de texto para el módulo
- **NO ejecutar migración remota. Solo local.**
- Lint + tsc + build deben pasar.

### PROMPT 14.2 — Server actions base (CRUD)
- `src/app/actions/monthly-planning.ts`
- `createMonthlyPlan()`, `updateMonthlyPlan()`, `deleteMonthlyPlan()`, `getMonthlyPlans()`, `getMonthlyPlanById()`
- `saveMonthlyPlanDocument()`, `deleteMonthlyPlanDocument()`
- `updateWeekStatus()`, `updateWeekContent()`, `approveWeek()`
- Tipos TypeScript exportados
- Lint + tsc + build

### PROMPT 14.3 — Server action: analizar documento
- En `monthly-planning.ts`: `analyzeDocumentAndProposePlan(planId, creditMode)`
- Usa `runWithAiCredits("monthly_planning_analyze_document", mode)`
- Prompt estructurado para generar JSON de semanas
- Parser robusto del output IA
- Guarda semanas en `monthly_plan_weeks` (status: `proposed`)
- Lint + tsc + build

### PROMPT 14.4 — UI base: página y wizard pasos 1–2
- `src/app/app/planificacion-mensual/page.tsx` (lista de planificaciones del usuario)
- Componente `NewMonthlyPlanButton` (formulario paso 1)
- Componente `MonthlyPlanDocumentStep` (paso 2: pegar texto)
- Añadir entrada en sidebar (app-sidebar + mobile-nav-drawer)
- Lint + tsc + build

### PROMPT 14.5 — UI: análisis y revisión del mapa
- Componente `MonthlyPlanAnalyzeStep` (paso 3: botón analizar + AiCreditEstimateBox)
- Componente `MonthlyPlanWeekReview` (paso 4: cards de semanas, aprobación, edición)
- Integra AiCreditModeSelector + AiCreditConfirmationPreference
- Lint + tsc + build

### PROMPT 14.6 — Server action: generar semana(s)
- `generateWeekPlan(weekId, creditMode)` → `monthly_planning_generate_week_plan`
- `generateWeekMaterials(weekId, creditMode)` → `monthly_planning_generate_week_materials`
- `generateMonthBundle(planId, weekIds, creditMode)` → `monthly_planning_generate_month_4w/5w`
- Streaming de progreso
- Lint + tsc + build

### PROMPT 14.7 — UI: selección, generación y progreso
- Componente `MonthlyPlanGenerateStep` (checkboxes de semanas, modo, costo, confirmar)
- Streaming de progreso por semana (similar a ReportWizard)
- Estados de semana actualizados en tiempo real
- Lint + tsc + build

### PROMPT 14.8 — UI: vista de materiales
- Componente `MonthlyPlanMaterialsView` (materiales por semana)
- Edición inline de cada material
- Botón "Ajuste menor" (si `adjustment_used = false`)
- Botón "Marcar como usada"
- Lint + tsc + build

### PROMPT 14.9 — Exportaciones y tablero de seguimiento
- API route `/api/exports/monthly-plan/[planId]/route.ts`
- API route `/api/exports/monthly-plan/week/[weekId]/route.ts`
- Componente `MonthlyPlanDashboard` (tablero Kanban + métricas)
- Botones de exportación DOCX
- Extender `data-retention.ts` para monthly planning
- Lint + tsc + build

### PROMPT 14.10 — QA global y cierre
- Revisión de navegación completa
- Pruebas de flujo completo (crear → analizar → aprobar → generar → exportar)
- Verificar RLS (usuario A no ve planificaciones de usuario B)
- Verificar créditos: reserva/commit/refund funcionan correctamente
- Actualizar `docs/CURRENT_PROJECT_STATUS.md`
- Lint + tsc + build + Preview deploy

---

## 20. Archivos probables a tocar en siguientes prompts

### Nuevos (crear)
| Archivo | Desde prompt |
|---------|-------------|
| `supabase/migrations/20260523000000_monthly_planning.sql` | 14.1 |
| `src/app/actions/monthly-planning.ts` | 14.2 |
| `src/app/app/planificacion-mensual/page.tsx` | 14.4 |
| `src/app/app/planificacion-mensual/[id]/page.tsx` | 14.5 |
| `src/components/monthly-planning/monthly-plan-form.tsx` | 14.4 |
| `src/components/monthly-planning/monthly-plan-list.tsx` | 14.4 |
| `src/components/monthly-planning/monthly-plan-document-step.tsx` | 14.4 |
| `src/components/monthly-planning/monthly-plan-analyze-step.tsx` | 14.5 |
| `src/components/monthly-planning/monthly-plan-week-review.tsx` | 14.5 |
| `src/components/monthly-planning/monthly-plan-generate-step.tsx` | 14.7 |
| `src/components/monthly-planning/monthly-plan-materials-view.tsx` | 14.8 |
| `src/components/monthly-planning/monthly-plan-dashboard.tsx` | 14.9 |
| `src/app/app/planificacion-mensual/layout.tsx` | 14.4 (si necesario) |
| `src/app/api/exports/monthly-plan/[planId]/route.ts` | 14.9 |
| `src/app/api/exports/monthly-plan/week/[weekId]/route.ts` | 14.9 |

### Modificar (existentes)
| Archivo | Desde prompt | Cambio |
|---------|-------------|--------|
| `src/lib/data-limits.ts` | 14.1 | Añadir límites de texto monthly planning |
| `src/lib/data-retention.ts` | 14.9 | Extender para monthly planning materials |
| `src/components/app-sidebar.tsx` | 14.4 | Añadir grupo "Planificación" + ítem |
| `src/components/mobile-nav-drawer.tsx` | 14.4 | Mismo ítem en mobile |
| `supabase/migrations/20260518000000_ai_credits_system.sql` | 14.1 | Solo la migración nueva hace las inserciones al catálogo |
| `docs/CURRENT_PROJECT_STATUS.md` | 14.1–14.10 | Actualizar en cada prompt |

---

## 21. Preguntas pendientes para Jorge

1. **Nombre final de la sección:** ¿"Planificación mensual" o prefieres otra opción de la lista?

2. **Posición en sidebar:** ¿Nuevo grupo "Planificación" entre "Seguimiento" y "Materiales", o dentro de "Materiales" como ítem adicional?

3. **Upload de archivo binario en MVP:** ¿Quieres que el MVP permita subir PDF/DOCX desde el principio, o prefieres empezar solo con texto pegado y agregar upload en una fase posterior?

4. **Sugerencia curricular:** ¿La función de sugerir qué documento buscar (orientación al docente) debe incluirse en el MVP o queda para después?

5. **Generación bundled vs. por semana:** ¿El flujo principal debe ser "generar todo el mes de una vez" (operación bundled, más barata) o "generar semana por semana según el docente va aprobando"? Ambas opciones son viables; la bundled es más económica para el usuario.

6. **Materiales por defecto en Modo Estándar:** El diseño excluye imágenes IA del costo base. ¿Confirmas que las imágenes IA serán siempre un pack opcional? ¿O quieres que en Completo se incluyan 2–3 imágenes de base sin pack?

7. **Ajuste menor:** ¿1 ajuste incluido por semana te parece correcto, o prefieres 1 por planificación completa?

8. **Retención:** ¿Los valores de retención propuestos (30d Free / 6m Aula / 12m Avanza / 24m Potencia) te parecen razonables o quieres ajustar algún tier?

9. **CTA plan:** Cuando un usuario Free llega a planificación mensual y no puede generar, ¿quieres bloquear la UI con un mensaje, o mostrar una demo sin créditos?

10. **Nombre de materiales en la UI:** ¿Usamos nombres técnicos ("guía imprimible", "rúbrica") o nombres docentes ("Material para imprimir", "Tabla de evaluación")?

---

## 22. Recomendación final

**Comenzar con PROMPT 14.1** inmediatamente. La migración de base de datos (tablas + catálogo) es la base de todo y no hay ambigüedad en el diseño.

El prompt 14.1 debe:
1. Crear la migración SQL local (sin ejecutarla remotamente).
2. Actualizar `data-limits.ts`.
3. Actualizar `CURRENT_PROJECT_STATUS.md`.
4. Pasar lint + tsc + build.
5. Crear commit local.
6. No hacer push.

El módulo puede construirse en paralelo al uso de las funciones existentes sin interferir. Los usuarios actuales no verán nada nuevo hasta que se añada la entrada en el sidebar (PROMPT 14.4).

La función "Planificación mensual" es la **feature de conversión más importante** del producto: convierte usuarios Free en Aula, y usuarios Aula en Avanza/Potencia. Debe diseñarse con esa intención comercial en mente en cada decisión de UX.
