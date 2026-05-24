# PROMPT 15.0 — Diseño maestro Preparación de pruebas

**Fecha:** 2026-05-24  
**Estado:** DISEÑO APROBADO ✅  
**Código implementado:** ❌ No — solo diseño documental  
**Commit:** pendiente (local, no push)

---

## 1. Objetivo del módulo

Permitir al profesor crear materiales de preparación de pruebas y reforzamiento con IA, de forma organizada, editable y exportable, integrados con el resto del ecosistema Profe A+.

**Casos de uso principales:**
- Generar una guía de preparación de prueba con preguntas, respuestas y explicaciones.
- Crear material de reforzamiento a partir de semanas planificadas.
- Preparar material de repaso rápido sin planificación previa.
- Compartir el material con estudiantes mediante link sin exponer datos privados.
- Organizar todos los materiales generados en una biblioteca interna tipo Drive.

**Regla pedagógica central:**  
La IA propone estructura y contenido. El docente valida, edita y aprueba. El material solo se publica cuando el docente lo decide.

---

## 2. Ubicación en navegación

**Grupo:** `materiales` (`id: "materiales"`, `title: "Materiales"`)  
— ya existe en `src/components/app-sidebar.tsx` (línea 127-128)

**Posición dentro del grupo:**
```
Materiales
├── Recursos pedagógicos         /app/recursos
├── Preparación de pruebas       /app/preparacion-pruebas   ← NUEVO (primero)
└── Documentos escolares         /app/documentos-institucionales
```

"Preparación de pruebas" va antes de "Documentos escolares" — es el módulo de mayor impacto directo en la práctica docente diaria.

**Ícono sugerido:** `BookCheck` (lucide-react) — diferente a los existentes.

**Accesos contextuales futuros (no en PROMPT 15.1):**
- Planificación mensual: botón en `MonthlyPlanWeekCard` → "Crear preparación desde esta semana"
- Banco de preguntas: guardar preguntas aprobadas del módulo al banco
- Apoyo a estudiantes: botón en reforzamiento → "Crear material de preparación"
- Evaluaciones: botón en resultados bajos → "Preparar material de refuerzo"

---

## 3. Casos de uso

| Caso | Flujo | Descripción |
|---|---|---|
| Preparar prueba desde planificación | A | Toma objetivos/contenidos de semanas específicas |
| Preparar material sin planificación | B | Entrada manual de asignatura/nivel/contenidos |
| Reforzamiento post-evaluación | B (con contexto) | Desde resultados bajos de evaluación |
| Repaso rápido de un tema | B | Input mínimo, estructura generada por IA |
| Compartir con estudiantes | Transversal | Link público temporal por token |
| Exportar para imprimir | Transversal | DOCX/PDF descargable |

---

## 4. Flujo A — Con planificación mensual

```
1. Seleccionar curso (opcional si el plan tiene course_id)
2. Seleccionar asignatura (se toma del plan si existe)
3. Seleccionar planificación mensual → lista de monthly_plans del usuario
4. Seleccionar semanas (1 o varias de las monthly_plan_weeks aprobadas/generadas)
5. Sistema trae automáticamente:
   - proposed_objectives de cada semana seleccionada
   - proposed_content de cada semana seleccionada
   - proposed_activities de cada semana seleccionada
   - materiales generados (monthly_plan_materials si los hay)
6. Elegir tipos de preguntas y cantidad
7. Elegir dificultad (fácil / mixta / difícil)
8. [IA] Sugerir blueprint (estructura detallada) → test_prep_suggest_blueprint
9. Profesor edita blueprint (cantidad por tipo, dificultad, tópicos)
10. Profesor confirma
11. [IA] Generar documento completo con preguntas + respuestas + explicaciones → test_prep_generate_document
12. Profesor revisa y edita manualmente
13. Profesor aprueba → estado: reviewed
14. Profesor publica (opcional) → estado: published
15. Sistema guarda en Biblioteca Profe A+
16. Profesor puede exportar DOCX/PDF y/o generar link compartible
```

**Datos que se toman del plan:**
- `subject`, `level`, `month_year`, `weeks_count`, `general_objective`
- Por semana: `week_number`, `week_label`, `proposed_objectives`, `proposed_content`, `proposed_activities`
- Si hay `course_id`: nombre del curso, nivel del curso

**Regla pedagógica:**
La planificación es contexto, no contenido literal. La IA usa los objetivos y contenidos como guía para generar preguntas pedagógicamente coherentes. El profesor valida todo.

---

## 5. Flujo B — Sin planificación mensual

```
1. Seleccionar curso (opcional)
2. Ingresar asignatura (campo libre)
3. Ingresar nivel/grado
4. Ingresar contenidos a evaluar (texto libre, se trunca a 3000 chars)
5. Ingresar objetivo de la prueba/preparación (texto libre)
6. Elegir habilidades a reforzar (opcionales, tags)
7. Elegir tipos de preguntas
8. Elegir dificultad
9. Elegir cantidad aproximada de preguntas
10. [IA] Sugerir blueprint → test_prep_suggest_blueprint
11. Profesor edita blueprint
12. Profesor confirma
13. [IA] Generar documento completo → test_prep_generate_document
14-16. Idéntico al Flujo A desde paso 12
```

---

## 6. UX propuesta

### Wizard de creación (6 pasos)

```
Preparación de pruebas — Nueva preparación

Paso 1 — Fuente del material
  ○ Desde planificación mensual   (muestra lista de planes recientes)
  ○ Ingresar contenidos manualmente

Paso 2 — Curso y asignatura
  · Curso (selector opcional)
  · Asignatura (texto libre, requerido)
  · Nivel/Grado (texto libre)

Paso 3 — Contenidos y habilidades
  · Contenidos a evaluar (textarea, max 3000 chars)
  · Objetivo de la prueba/preparación (textarea, max 800 chars)
  · Habilidades a reforzar (tags, opcionales)
  [Si Flujo A: estos campos se prellenan desde las semanas seleccionadas]

Paso 4 — Tipos de preguntas
  Pills multi-selección:
  ✓ Alternativas   ✓ Verdadero/Falso   ○ Términos pareados
  ✓ Completar      ○ Desarrollo breve  ○ Desarrollo largo
  ○ Resolución     ○ Cálculo           ○ Comprensión lectora
  ○ Análisis caso  ○ Mixto
  Selector: Dificultad (Fácil / Mixta / Difícil)
  Número aproximado de preguntas (slider 5-40)

Paso 5 — Propuesta IA (blueprint)
  [Estado: generando blueprint…]
  → Blueprint editable:
    Sección 1: Alternativas × 10 — Dificultad: mixta
    Sección 2: Verdadero/Falso × 5 — Dificultad: fácil
    Sección 3: Desarrollo × 3 — Dificultad: difícil
  Totales: 18 preguntas, costo estimado: 100 créditos
  [Editar distribución]

Paso 6 — Generar documento
  Resumen visual de todo lo configurado
  Selector modo IA: Ahorro / Estándar / Completo
  AiCreditEstimateBox
  AiCreditConfirmationDialog
  Botón: Generar documento
```

### Biblioteca de materiales (lista)
```
Preparación de pruebas — Mis materiales

[Filtros: Asignatura / Nivel / Estado / Fecha]
[Botón: Nueva preparación]

Cards:
├─ Título
├─ Asignatura · Nivel
├─ Cantidad de preguntas
├─ Estado (borrador / revisado / publicado / archivado)
├─ Fecha de creación
└─ Acciones: Ver · Editar · Exportar · Compartir · Archivar
```

### Vista de detalle del documento
```
/app/preparacion-pruebas/[id]

Header:
├─ Título editable
├─ Estado (badge)
├─ Asignatura / Nivel / Curso
└─ Acciones: Exportar DOCX · Exportar PDF · Compartir · Archivar

Secciones editables:
├─ Encabezado (datos del documento)
├─ Instrucciones para estudiantes
├─ Preguntas (por sección)
│  ├─ Botón: Regenerar sección con IA
│  └─ Edición manual por pregunta
├─ Respuestas y explicaciones (separadas)
└─ Consejos de estudio
```

**La UI debe mostrar siempre:**
- Fuente usada (planificación o manual)
- Asignatura, nivel, cantidad de preguntas
- Tipos de preguntas incluidos
- Si las respuestas van al final (sí por defecto)
- Costo estimado antes de gastar
- Saldo actual
- Confirmación obligatoria antes de gastar créditos

---

## 7. Tipos de preguntas soportadas

| Valor DB | Texto UI | Descripción |
|---|---|---|
| `alternatives` | Alternativas | Múltiple opción, 4 o 5 opciones, una correcta |
| `true_false` | Verdadero o falso | Afirmación verdadera o falsa |
| `matching` | Términos pareados | Columna A con columna B |
| `fill_blank` | Completar oraciones | Texto con espacio en blanco |
| `short_answer` | Desarrollo breve | Respuesta corta (1-3 oraciones) |
| `long_answer` | Desarrollo largo | Respuesta extensa (párrafo o más) |
| `problem_solving` | Resolución de problemas | Problema abierto con pasos |
| `calculation` | Cálculo matemático | Operación con procedimiento paso a paso |
| `reading_comprehension` | Comprensión lectora | Texto base + preguntas |
| `case_analysis` | Análisis de caso | Situación contextualizada |
| `mixed` | Mixto | Combinación libre |

### Estructura de cada pregunta

```typescript
interface TestPrepQuestion {
  id: string;
  document_id: string;
  user_id: string;
  order_index: number;
  section_label: string | null;   // "Sección 1 — Alternativas"
  question_number: number;
  question_text: string;
  question_type: QuestionType;
  options: string[] | null;       // Para alternatives/matching
  correct_answer: string;
  explanation: string;            // Explicación de por qué es correcta
  calculation_steps: string | null; // Pasos numéricos si aplica
  difficulty: "easy" | "medium" | "hard";
  topic: string | null;           // Subtema dentro del contenido
  skill: string | null;           // Habilidad evaluada
  points: number;                 // Puntaje asignado (default 1)
}
```

---

## 8. Documento final — Estructura recomendada

### Página 1 — Portada / Encabezado
```
[Logo Profe A+ opcional]
PREPARACIÓN DE PRUEBA / GUÍA DE REFORZAMIENTO

Asignatura: _______________
Nivel/Grado: _______________
Nombre del estudiante: _______________
Fecha: _______________

Contenidos evaluados:
[texto libre]

Objetivo:
[texto libre]

Instrucciones para el/la estudiante:
[texto libre]

Recomendación de estudio:
[texto libre]

Distribución de preguntas:
· Sección 1 — Alternativas: 10 preguntas (10 pts)
· Sección 2 — Verdadero/Falso: 5 preguntas (5 pts)
· Sección 3 — Desarrollo: 3 preguntas (15 pts)
Total: 18 preguntas / 30 puntos
```

### Páginas siguientes — Preguntas
```
Organización por secciones:
- Sección 1: Alternativas (con letras A-D o A-E)
- Sección 2: Verdadero/Falso
- Sección 3: Completar oraciones
- Sección 4: Desarrollo breve/largo
- Sección 5: Resolución/Cálculo (con espacio para procedimiento)
- Sección 6: Comprensión lectora (texto base + preguntas al pie)

Cada pregunta:
- Numeración clara y continua
- Espacio para responder cuando corresponda
- Puntaje visible por pregunta
```

### Última hoja/sección — Respuestas + Pauta
```
─────────────────────────────
RESPUESTAS Y PAUTA
─────────────────────────────

Sección 1 — Alternativas
1. B — [explicación breve de por qué B es correcta]
2. D — [explicación]
...

Sección 3 — Desarrollo
7. Respuesta esperada: [texto]
   Criterios de evaluación: [criterios]

Sección 5 — Cálculo
9. Solución paso a paso:
   Paso 1: [operación]
   Paso 2: [operación]
   Resultado: [valor]

─────────────────────────────
CONSEJOS DE ESTUDIO
─────────────────────────────
[texto generado o editado por el docente]
```

### Versiones contempladas (diseño, implementación posterior)
| Versión | Descripción |
|---|---|
| Estándar (actual) | Preguntas + respuestas al final en el mismo archivo |
| Versión estudiante sin respuestas | Solo preguntas — link o archivo separado |
| Versión estudiante con respuestas | Igual que estándar |
| Versión docente completa | Preguntas + respuestas + criterios detallados + notas pedagógicas |

**MVP:** Solo versión estándar (respuestas al final). Las otras versiones son futuras.

---

## 9. Respuestas, explicaciones y cálculos

**Principios de diseño:**

1. **Respuestas al final por defecto** — toggle futuro para separarlas.
2. **Explicación obligatoria** — cada pregunta debe tener al menos una oración explicando por qué la respuesta es correcta.
3. **Cálculo paso a paso** — solo para tipos `calculation` y `problem_solving`. La IA genera los pasos numerados.
4. **Criterios de desarrollo** — para `long_answer` y `case_analysis`, la IA genera criterios de evaluación.
5. **Edición libre** — el docente puede editar cualquier campo después de la generación.

**Regla de regeneración sin IA:**
- Si el archivo DOCX/PDF expiró o se necesita una nueva exportación, se puede regenerar desde el contenido estructurado aprobado **sin consumir Créditos IA**.
- Solo si se pide regenerar contenido con IA (nueva sección, ajuste de preguntas, nueva variante) se consumen créditos.

---

## 10. Biblioteca tipo Drive Profe A+

### Nombre visible
"Mis preparaciones" o "Biblioteca de materiales"  
— dentro del módulo, no un módulo separado.

### Arquitectura
```
Metadata y contenido editable: Supabase Postgres (test_prep_documents, test_prep_questions)
Archivos DOCX/PDF exportados: Supabase Storage (MVP) → R2 (futuro)
Links compartibles: ruta propia /compartir/material/[token]
```

### Capa de abstracción StorageProvider
Diseñada desde el día 1 para evitar lock-in:

```typescript
interface StorageProvider {
  uploadFile(params: {
    bucket: string;
    path: string;
    buffer: Buffer;
    contentType: string;
    metadata?: Record<string, string>;
  }): Promise<{ path: string; size: number }>;

  createSignedDownloadUrl(params: {
    bucket: string;
    path: string;
    expiresInSeconds: number;
  }): Promise<{ url: string; expiresAt: Date }>;

  deleteFile(params: {
    bucket: string;
    path: string;
  }): Promise<void>;

  getFileMetadata(params: {
    bucket: string;
    path: string;
  }): Promise<{ size: number; contentType: string; lastModified: Date } | null>;
}
```

Implementación MVP: `supabaseStorageProvider`  
Implementación futura: `r2StorageProvider`

### Bucket MVP
```
Nombre: test-prep-exports
Tipo: privado (no público)
Estructura de paths:
  {user_id}/{document_id}/{export_id}.docx
  {user_id}/{document_id}/{export_id}.pdf
```

### Patrón de descarga (igual que institutional-documents ya existente)
```
GET /api/exports/test-prep/[id]
→ verifica autenticación
→ busca en test_prep_exports (RLS: user_id = auth.uid())
→ genera signed URL temporal (15 minutos)
→ redirige o devuelve el archivo
```

---

## 11. Estrategia de storage bajo costo

### MVP — Supabase Storage (inmediato)
| Aspecto | Decisión |
|---|---|
| Bucket | `test-prep-exports` (privado) |
| Autenticación | Signed URLs temporales (15 min para descarga autenticada del docente) |
| Compartir | Signed URL temporal (1-7 días) almacenada en DB, no expuesta directamente |
| Costos | Incluido en tier de Supabase actual |
| Límite | 1 GB en tier gratuito de Supabase, suficiente para MVP |

**Ventajas sobre Storage directamente para alumnos:**  
No se expone la URL de Supabase Storage. El alumno solo ve `/compartir/material/[token]`. El servidor genera la signed URL en cada solicitud dentro del período de validez del share link.

### Escalabilidad futura — Cloudflare R2
| Aspecto | Decisión |
|---|---|
| Proveedor | Cloudflare R2 |
| Egress | Gratis (ventaja principal vs S3) |
| Migración | Cambiar `supabaseStorageProvider` por `r2StorageProvider` — sin cambios en el resto del código |
| Cuándo migrar | Cuando el volumen de descargas por alumnos genere costos significativos en Supabase |

**Por qué Supabase primero:** Ya lo usamos, integración inmediata, RLS, menos complejidad. R2 cuando el egress sea un problema real.

---

## 12. Retención por plan

### Política de retención de archivos (DOCX/PDF)

| Plan | Docs activos | Archivo descargable | Share link activo | Archivo tras archivar |
|---|---|---|---|---|
| Free | 3 | 7 días | 7 días | Se elimina al archivar |
| Aula | 50 | 90 días | 30 días | 180 días |
| Avanza | 200 | 12 meses | 90 días | 12 meses |
| Potencia | 500 | 24 meses | hasta fin año escolar | 24 meses |

### Reglas adicionales

1. **Contenido estructurado (Postgres)** se conserva siempre mientras el documento esté activo — no se borra al expirar el archivo.
2. **Regenerar DOCX/PDF desde contenido aprobado NO consume Créditos IA** — es solo una operación de exportación.
3. Al expirar el archivo: el documento sigue accesible en la biblioteca, pero el botón "Exportar" regenera el archivo al hacer click.
4. Al revocar un share link: el token se invalida en DB, el alumno ya no puede descargar.
5. **Límite de docs activos:** Al llegar al límite, el sistema sugiere archivar — no bloquea la creación silenciosamente.

### Cron job sugerido
```
/api/cron/test-prep/cleanup-expired-exports
→ busca test_prep_exports con expires_at < now()
→ elimina archivos del storage
→ actualiza estado a 'expired'
→ no elimina el registro de DB (mantiene historial)
```

---

## 13. Share links para estudiantes

### Ruta pública
```
/compartir/material/[token]
```

### Diseño del token
```typescript
// Generación: nanoid(32) o crypto.randomUUID() — suficientemente largo
// Almacenamiento: hash SHA-256 del token en DB, token raw nunca almacenado
// URL: /compartir/material/abc123def456...  (token raw en URL)
// Verificación: hash del token recibido === stored_token_hash
```

### Tabla test_prep_share_links
```sql
id              uuid PK
document_id     uuid FK test_prep_documents
user_id         uuid FK profiles
token_hash      text UNIQUE  -- SHA-256 del token raw
created_at      timestamptz
expires_at      timestamptz nullable  -- null = sin expiración fija
revoked_at      timestamptz nullable
download_count  int default 0
max_downloads   int nullable         -- null = sin límite
allowed_formats text[] default '{pdf}' -- 'pdf', 'docx'
label           text nullable        -- nombre del link ("Grupo 3B")
```

### Seguridad del share link

| Regla | Implementación |
|---|---|
| No expone user_id | El token no contiene ID del usuario |
| No expone course_id | La ruta pública no muestra datos del curso |
| No expone storage path | El servidor obtiene la signed URL internamente |
| Expiración | Configurada por plan — 7/30/90 días o fin de año escolar |
| Revocación | Campo `revoked_at` — verificado en cada solicitud |
| Límite de descargas | Campo `max_downloads` opcional |
| Rate limiting | Implementar en middleware para `/compartir/*` |
| Datos privados no visibles | El alumno solo ve título, asignatura, nivel, preguntas y respuestas |

### Experiencia del alumno en `/compartir/material/[token]`
```
[Sin cuenta requerida]

PREPARACIÓN PARA LA PRUEBA
Asignatura: Lenguaje y Comunicación
Nivel: 1° Básico
[Botón: Descargar PDF]
[Botón: Ver en pantalla]

Válido hasta: [fecha]
Generado por tu profesor con Profe A+
```

---

## 14. Matriz definitiva inicial de Créditos IA

### Operaciones que consumen créditos

| Operación | Ahorro | Estándar | Completo |
|---|---:|---:|---:|
| `test_prep_suggest_blueprint` | 60 | 100 | 180 |
| `test_prep_generate_document` | 280 | 520 | 950 |
| `test_prep_adjust_document` | 100 | 200 | 350 |
| `test_prep_regenerate_section` | 120 | 240 | 420 |
| `test_prep_answer_key_rebuild` | 100 | 180 | 320 |
| `test_prep_generate_variant` *(futuro)* | 160 | 300 | 520 |

### Flujo completo de costo
| Escenario | Créditos totales |
|---|---|
| Ahorro completo (blueprint + documento) | 60 + 280 = **340** |
| Estándar completo | 100 + 520 = **620** |
| Completo premium | 180 + 950 = **1.130** |

### Diferencia por modo

| Aspecto | Ahorro | Estándar | Completo |
|---|---|---|---|
| Cantidad de preguntas | 10-12 | 18-25 | 30-40 |
| Tipos de preguntas | 2-3 | 3-5 | 4-7 |
| Calidad de explicaciones | Breves | Explicadas | Detalladas |
| Cálculos paso a paso | Simplificados | Estándar | Completos |
| Consejos de estudio | 1-2 tips | 3-4 párrafos | Guía completa |
| Criterios de desarrollo | No incluidos | Básicos | Completos |

### Operaciones que NO consumen créditos

| Acción | Motivo |
|---|---|
| Guardar borrador | No hay IA involucrada |
| Editar manualmente cualquier campo | No hay IA involucrada |
| Ver preview del documento | No hay IA involucrada |
| Aprobar documento | No hay IA involucrada |
| Exportar DOCX/PDF desde contenido aprobado | No hay IA — solo renderizado |
| Regenerar archivo expirado | No hay IA — solo renderizado |
| Descargar | No hay IA involucrada |
| Generar share link | No hay IA involucrada |
| Revocar share link | No hay IA involucrada |
| Ver estadísticas | No hay IA involucrada |
| Archivar | No hay IA involucrada |

---

## 15. Diferenciadores frente a ChatGPT/Gemini pagados

| Característica | ChatGPT/Gemini | Profe A+ |
|---|---|---|
| Integración con curso real | ❌ | ✅ Nombre, nivel, historial |
| Integración con planificación mensual | ❌ | ✅ Semanas, objetivos, contenidos |
| Selección de semanas específicas | ❌ | ✅ |
| Banco de preguntas propio | ❌ | ✅ Guarda preguntas aprobadas |
| Respuestas al final listas para entregar | ❌ Hay que pedirlo cada vez | ✅ Por defecto |
| Cálculos paso a paso estructurados | Varía | ✅ Por tipo de pregunta |
| Exportación DOCX/PDF | ❌ | ✅ |
| Biblioteca tipo Drive organizada | ❌ | ✅ Por asignatura/nivel/fecha |
| Link compartible sin cuenta para alumnos | ❌ | ✅ |
| Retención y expiración por plan | ❌ | ✅ |
| Revocación de links | ❌ | ✅ |
| Contexto curricular chileno / OA / UTP | ❌ Hay que explicarlo cada vez | ✅ Integrado |
| Validación docente obligatoria | ❌ La IA es la fuente | ✅ Solo el docente publica |
| Control visible de créditos antes de gastar | ❌ | ✅ |
| Guardado automático por curso/asignatura | ❌ | ✅ |
| Regeneración de archivo sin IA | ❌ | ✅ No consume créditos |
| Preparación desde material ya planificado | ❌ Prompt vacío | ✅ Desde semanas reales |

**Idea central:**  
ChatGPT y Gemini generan texto. Profe A+ entrega un **flujo docente completo**: planificado, editable, exportable, compartible y organizado, sin que el profesor tenga que saber redactar prompts.

---

## 16. Integraciones con módulos existentes

### Planificación mensual (prioritaria)
```
Tablas: monthly_plans, monthly_plan_weeks, monthly_plan_materials

Integración:
- En test_prep_documents: campos source_plan_id (FK) y source_week_ids (uuid[])
- En MonthlyPlanWeekCard: botón futuro "Crear preparación desde esta semana"
- En wizard: dropdown "Desde planificación mensual" → lista de monthly_plans
```

### Banco de preguntas
```
Tablas: question_bank_items

Integración futura:
- Al aprobar un documento, opción "Guardar preguntas seleccionadas al banco"
- En wizard: opción "Incluir preguntas del banco"
- Mapeo: test_prep_questions → question_bank_items (shared structure compatible)
```

### Apoyo a estudiantes / Reforzamiento
```
Tablas: reinforcement_suggestions

Integración futura:
- En reinforcement_suggestions: botón "Crear material de preparación"
- source_reinforcement_id en test_prep_documents
```

### Evaluaciones
```
Tablas: evaluations (existente)

Integración futura:
- Desde resultados bajos: "Crear preparación enfocada en estos contenidos"
- source_evaluation_id en test_prep_documents
```

---

## 17. Modelo de datos propuesto

### Recomendación final: 4 tablas + StorageProvider

Se eligió simplificar eliminando `test_prep_blueprints` (el blueprint se puede guardar como JSON en `test_prep_documents.blueprint_json`) y `storage_usage_ledger` (el control de uso se hace en `test_prep_exports` + un campo de contador en profiles).

---

### Tabla 1: `test_prep_documents`
```sql
CREATE TABLE public.test_prep_documents (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Metadatos del documento
  title               text NOT NULL,
  subject             text NOT NULL,
  level               text,
  course_id           uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  
  -- Fuente del material
  source_type         text NOT NULL DEFAULT 'manual'
    CHECK (source_type IN ('manual', 'monthly_plan', 'reinforcement', 'evaluation')),
  source_plan_id      uuid REFERENCES public.monthly_plans(id) ON DELETE SET NULL,
  source_week_ids     uuid[] DEFAULT '{}',
  source_reinforcement_id uuid,
  source_evaluation_id    uuid,
  
  -- Contenido estructurado (texto editable)
  contents_text       text,           -- Contenidos evaluados
  objective_text      text,           -- Objetivo de la prueba
  skills_text         text,           -- Habilidades a reforzar
  instructions_text   text,           -- Instrucciones para el estudiante
  study_tips_text     text,           -- Consejos de estudio
  
  -- Configuración del documento
  credit_mode         text NOT NULL DEFAULT 'standard'
    CHECK (credit_mode IN ('ahorro', 'standard', 'completo')),
  question_types      text[] DEFAULT '{}',
  difficulty          text NOT NULL DEFAULT 'mixed'
    CHECK (difficulty IN ('easy', 'mixed', 'hard')),
  include_answers     boolean NOT NULL DEFAULT true,
  total_questions     int,
  total_points        int,
  
  -- Blueprint (JSON de la estructura propuesta por IA, editada por el docente)
  blueprint_json      jsonb,
  
  -- Estado
  status              text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'blueprint_ready', 'generated', 'reviewed', 'published', 'archived')),
  
  -- Timestamps
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX idx_test_prep_docs_user_id ON public.test_prep_documents(user_id);
CREATE INDEX idx_test_prep_docs_status  ON public.test_prep_documents(user_id, status);
CREATE INDEX idx_test_prep_docs_course  ON public.test_prep_documents(course_id);
CREATE INDEX idx_test_prep_docs_plan    ON public.test_prep_documents(source_plan_id);

-- RLS
ALTER TABLE public.test_prep_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner full access on test_prep_documents"
  ON public.test_prep_documents FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
```

---

### Tabla 2: `test_prep_questions`
```sql
CREATE TABLE public.test_prep_questions (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id         uuid NOT NULL REFERENCES public.test_prep_documents(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Posición y estructura
  order_index         int NOT NULL DEFAULT 0,
  question_number     int NOT NULL,
  section_label       text,           -- "Sección 1 — Alternativas"
  
  -- Contenido
  question_text       text NOT NULL,
  question_type       text NOT NULL
    CHECK (question_type IN (
      'alternatives','true_false','matching','fill_blank',
      'short_answer','long_answer','problem_solving',
      'calculation','reading_comprehension','case_analysis','mixed'
    )),
  options             jsonb,          -- array de strings para alternatives/matching
  correct_answer      text NOT NULL,
  explanation         text NOT NULL,  -- Por qué es correcta
  calculation_steps   text,           -- Pasos para cálculo/resolución
  
  -- Clasificación pedagógica
  difficulty          text NOT NULL DEFAULT 'medium'
    CHECK (difficulty IN ('easy', 'medium', 'hard')),
  topic               text,           -- Subtema
  skill               text,           -- Habilidad evaluada
  points              int NOT NULL DEFAULT 1,
  
  -- Timestamps
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX idx_test_prep_questions_doc  ON public.test_prep_questions(document_id);
CREATE INDEX idx_test_prep_questions_user ON public.test_prep_questions(user_id);

-- RLS
ALTER TABLE public.test_prep_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner full access on test_prep_questions"
  ON public.test_prep_questions FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
```

---

### Tabla 3: `test_prep_exports`
```sql
CREATE TABLE public.test_prep_exports (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id         uuid NOT NULL REFERENCES public.test_prep_documents(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Archivo
  format              text NOT NULL CHECK (format IN ('docx', 'pdf')),
  storage_bucket      text NOT NULL,    -- 'test-prep-exports'
  storage_path        text NOT NULL,    -- '{user_id}/{document_id}/{export_id}.docx'
  file_size_bytes     bigint,
  
  -- Vigencia
  created_at          timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz,      -- null = no expira por tiempo
  downloaded_at       timestamptz,      -- Última descarga del docente
  deleted_at          timestamptz,      -- Cuando el archivo fue eliminado del storage
  
  -- Estado
  status              text NOT NULL DEFAULT 'ready'
    CHECK (status IN ('generating', 'ready', 'expired', 'deleted', 'error'))
);

-- Índices
CREATE INDEX idx_test_prep_exports_doc    ON public.test_prep_exports(document_id);
CREATE INDEX idx_test_prep_exports_user   ON public.test_prep_exports(user_id);
CREATE INDEX idx_test_prep_exports_status ON public.test_prep_exports(status, expires_at);

-- RLS
ALTER TABLE public.test_prep_exports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner read on test_prep_exports"
  ON public.test_prep_exports FOR SELECT
  USING (user_id = auth.uid());
```

---

### Tabla 4: `test_prep_share_links`
```sql
CREATE TABLE public.test_prep_share_links (
  id                  uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id         uuid NOT NULL REFERENCES public.test_prep_documents(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  export_id           uuid REFERENCES public.test_prep_exports(id) ON DELETE SET NULL,
  
  -- Seguridad del token
  token_hash          text NOT NULL UNIQUE,  -- SHA-256 del token raw (nunca almacenar el raw)
  
  -- Configuración
  label               text,                  -- "Grupo 3B Semana 1"
  allowed_formats     text[] DEFAULT '{pdf}',
  
  -- Expiración y revocación
  expires_at          timestamptz,           -- null = sin límite temporal
  revoked_at          timestamptz,           -- null = activo
  max_downloads       int,                   -- null = sin límite
  download_count      int NOT NULL DEFAULT 0,
  
  -- Timestamps
  created_at          timestamptz NOT NULL DEFAULT now(),
  last_accessed_at    timestamptz
);

-- Índices
CREATE UNIQUE INDEX idx_test_prep_links_token ON public.test_prep_share_links(token_hash);
CREATE INDEX idx_test_prep_links_doc          ON public.test_prep_share_links(document_id);
CREATE INDEX idx_test_prep_links_user         ON public.test_prep_share_links(user_id);

-- RLS: el docente gestiona sus links; la ruta pública /compartir/* accede via service role
ALTER TABLE public.test_prep_share_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner full access on test_prep_share_links"
  ON public.test_prep_share_links FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
-- Nota: la ruta /compartir/material/[token] usa service role para verificar el token_hash
-- sin exponer datos privados. El service role solo retorna los campos necesarios para la UI pública.
```

---

## 18. RLS y seguridad

| Área | Decisión |
|---|---|
| `user_id` obligatorio | En todas las tablas — RLS owner-only para operaciones del docente |
| Ownership check | `.eq("user_id", user.id)` en todas las queries — nunca solo `.eq("id", id)` |
| `course_id` validado | Al crear/leer, verificar que el curso pertenece al usuario |
| Storage privado | Bucket `test-prep-exports` sin acceso público |
| Signed URLs temporales | 15 minutos para descarga del docente; tiempo configurable por plan para shares |
| Share token | SHA-256 del token en DB; token raw nunca almacenado; verificación constante |
| Expiración | Verificada en cada request antes de generar signed URL |
| Revocación | Verificada en cada request |
| Alumno en `/compartir/[token]` | Solo ve: título, asignatura, nivel, instrucciones, preguntas, respuestas — nunca: user_id, course_id, storage path, datos de estudiantes |
| Service role | Solo en la ruta `/compartir/material/[token]` para verificar el token. El resto usa `getUser()` + RLS. |
| Server actions | Todas protegidas con `const { data: { user } } = await supabase.auth.getUser()` como primer check |
| Logs | Sin prompts completos, sin documentos completos, sin API keys — misma política que en el resto del sistema |
| Rate limiting | Middleware para `/compartir/*` (evitar scraping de links) |
| `getSession()` | No se usa en server actions — solo `getUser()` |

---

## 19. Rutas propuestas

| Ruta | Tipo | Descripción |
|---|---|---|
| `/app/preparacion-pruebas` | Server Component | Lista de materiales del docente |
| `/app/preparacion-pruebas/nuevo` | Server Component + Client Wizard | Wizard de creación |
| `/app/preparacion-pruebas/[id]` | Server Component | Vista de detalle/edición |
| `/app/preparacion-pruebas/[id]/editar` | Client Component | Edición de preguntas (futuro) |
| `/compartir/material/[token]` | Server Component público | Vista del alumno (sin auth) |
| `/api/exports/test-prep/[id]` | Route Handler GET | Descarga DOCX/PDF (requiere auth) |
| `/api/share/test-prep/[token]` | Route Handler GET | Descarga pública por token |
| `/api/cron/test-prep/cleanup` | Route Handler (cron) | Limpieza de archivos expirados |

---

## 20. Plan de implementación por prompts

| Prompt | Objetivo | Entregables |
|---|---|---|
| **15.0** | Diseño maestro (este documento) | `PROMPT_15_0_TEST_PREP_MASTER_DESIGN.md` |
| **15.1** | Base de datos, RLS y storage | Migración SQL con 4 tablas, RLS, bucket declaration, seed del catálogo IA |
| **15.2** | Server actions base sin IA | CRUD: crear, leer, actualizar, archivar documentos y preguntas |
| **15.3** | UI wizard + biblioteca | Wizard 6 pasos, lista de materiales, vista de detalle (sin IA activa) |
| **15.4** | IA sugiere blueprint | `suggestTestPrepBlueprint` action + UI de edición de blueprint |
| **15.5** | IA genera documento estructurado | `generateTestPrepDocument` action + vista de preguntas/respuestas editables |
| **15.6** | Export DOCX/PDF + storage | `generateDocxBuffer` adaptado, `StorageProvider` interface, upload/signed URL |
| **15.7** | Links compartibles | Generación de tokens, `/compartir/material/[token]`, revocación |
| **15.8** | Integraciones | Botón desde planificación mensual, guardar al banco de preguntas |
| **15.9** | QA Preview STAGING | Deploy Preview, QA manual interactivo, verificación end-to-end |

---

## 21. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Prompt de generación demasiado grande para contexto Gemini | Media | Alto | Limitar contenidos a 3000 chars, objetivo a 800 chars, usar contexto comprimido de semanas |
| Archivo DOCX con muchas preguntas (>40) queda pesado | Baja | Medio | Cap de 40 preguntas en UI; paginación en DOCX para secciones largas |
| Token de share link comprometido | Baja | Medio | Token largo (nanoid 32), hash SHA-256, expiración corta por defecto, rate limiting |
| Expiración de Supabase Storage signed URLs en descargas lentas | Baja | Bajo | Signed URLs de 15 min para descarga; regenerar si expira (sin costo IA) |
| Costo de storage para usuarios con muchos documentos | Media | Medio | Retención por plan; limpieza automática de archivos archivados; R2 como opción futura |
| Complejidad del wizard de 6 pasos en mobile | Media | Medio | Wizard colapsable/simplificado en mobile; diseño responsive desde PROMPT 15.3 |
| IA genera preguntas repetitivas o de baja calidad | Media | Alto | Instrucciones explícitas de diversidad en el prompt; el docente siempre revisa y edita |

---

## 22. Recomendación final

### Decisiones confirmadas
1. **Grupo de navegación:** `materiales` — primera posición, antes de "Documentos escolares".
2. **Tablas:** 4 tablas simplificadas (`test_prep_documents`, `test_prep_questions`, `test_prep_exports`, `test_prep_share_links`).
3. **Blueprint:** Como JSON en `test_prep_documents.blueprint_json` — no tabla separada.
4. **Storage:** Supabase Storage privado en MVP con interfaz `StorageProvider` para migrar a R2 sin cambios de lógica.
5. **Share link:** Token raw en URL, hash en DB, nunca token en servidor.
6. **Créditos IA:** Solo se cobran en operaciones que llaman a Gemini. Export/regeneración/edición manual: gratis.
7. **Respuestas al final:** Por defecto siempre. Versiones separadas son fase futura.
8. **Blueprint + generación:** Dos pasos separados con créditos separados, para que el docente pueda revisar la estructura antes de gastar los créditos del documento completo.

### Próximo paso inmediato
**PROMPT 15.1** — Crear la migración SQL con las 4 tablas, RLS, seed del catálogo de operaciones IA, y declaración del bucket de Storage. Sin implementar código funcional todavía.
