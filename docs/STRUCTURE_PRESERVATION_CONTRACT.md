# PROFEA — Contrato de Preservación de Estructura

## Propósito

Este documento establece las reglas que deben respetarse en todas las fases de desarrollo de PROFEA. Cualquier agente (Claude, Cursor, Antigravity u otro) debe leer y respetar este contrato antes de modificar el repositorio.

---

## Estructura actual protegida

```
PROFEAPLUS/
├── .gitignore
├── package.json
├── package-lock.json          ← package manager oficial: npm
├── next.config.ts
├── tsconfig.json
├── eslint.config.mjs
├── postcss.config.mjs
├── components.json
├── contracts/                 ← esquemas de API, DB y prompts
├── docs/                      ← documentación del proyecto (incluyendo este archivo)
├── prompts/                   ← CARPETA PROTEGIDA (ver sección dedicada)
│   └── v1/                    ← versión actual de prompts
├── public/
├── src/
│   ├── app/
│   │   ├── actions/           ← server actions
│   │   ├── api/               ← API routes
│   │   └── app/               ← rutas frontend autenticadas
│   ├── components/            ← componentes React
│   └── lib/                   ← utilidades, clientes, grafos IA
└── supabase/
    └── migrations/            ← MIGRACIONES INMUTABLES (ver sección dedicada)
```

---

## Reglas de la carpeta `prompts/`

### La carpeta `prompts/` es PROTEGIDA.

1. **No borrar** `prompts/` ni ninguna subcarpeta dentro de ella.
2. **No vaciar** `prompts/` ni ningún archivo que contenga.
3. **No renombrar** la carpeta principal ni sus versiones (`v1/`, `v2/`, etc.).
4. **No absorber** el contenido de prompts hacia código inline sin documentar el motivo y versionar el cambio.
5. Si un prompt cambia, se **versiona**: se crea `prompts/v2/` con los prompts nuevos. El directorio `v1/` se mantiene.
6. Si un prompt se elimina por obsolescencia, se **documenta** en `docs/CHANGELOG.md` antes de borrar.
7. Los prompts sensibles (estilo docente, feedback de alumnos, comunicaciones a apoderados) **no deben estar inline** en el código sin justificación explícita.

### Estado actual de `prompts/`

- `prompts/v1/` existe con un archivo `.keep` (directorio reservado para prompts versionados).
- Los prompts actuales están inline en las actions (`messages.ts`, `memory.ts`, `style.ts`, `grading/nodes.ts`).
- **Observación para fases futuras**: migrar prompts inline a `prompts/v1/` es una mejora deseable, pero no se hace en Fase A.

---

## Reglas de migraciones

### Las migraciones antiguas son INMUTABLES.

1. **No editar** ningún archivo en `supabase/migrations/` que ya haya sido creado.
2. Las migraciones existentes son:
   - `20260307000000_init.sql`
   - `20260307000001_style_profiles.sql`
   - `20260307000002_documents.sql`
   - `20260307000003_rubrics_assessments.sql`
   - `20260307000004_memories.sql`
   - `20260307000004_messages.sql`
   - `20260314000000_fix_usage_insert_and_search_path.sql`
   - `20260428000000_pseudonymize_students.sql`
3. Cualquier cambio de base de datos en fases futuras **crea una migración nueva** con timestamp posterior.
4. No se crean migraciones "correctivas" que modifiquen el efecto de migraciones anteriores sin documentar el motivo en `docs/CHANGELOG.md`.

---

## Reglas generales de modificación

| Acción | Regla |
|--------|-------|
| Agregar un archivo nuevo | Permitido sin confirmación |
| Editar un archivo existente | Permitido si no rompe contrato ni tests |
| Eliminar un archivo existente | **Requiere reporte previo y confirmación del usuario** |
| Renombrar un archivo | **Requiere reporte previo y confirmación del usuario** |
| Eliminar una carpeta | **Requiere reporte previo y confirmación del usuario** |
| Editar una migración antigua | **Prohibido** — crear migración nueva |
| Modificar `prompts/` | Solo versionar, nunca borrar |
| Cambiar estructura de `src/` | Solo con justificación técnica documentada |

---

## Principio de adición incremental

Las mejoras se añaden de forma incremental:

- **Agregar**, no reemplazar.
- **Versionar**, no sobreescribir.
- **Documentar**, no silenciar.
- **Reportar**, no asumir.

Si durante el trabajo se detecta algo obsoleto o problemático, se **reporta como observación** sin eliminarlo. El usuario decide si eliminarlo en una sesión separada.

---

## Antes de eliminar cualquier archivo

El agente (Claude, Cursor, Antigravity u otro) DEBE:

1. Reportar el archivo detectado como candidato a eliminación.
2. Explicar por qué considera que es obsoleto o innecesario.
3. Esperar confirmación explícita del usuario.
4. Solo entonces proceder con la eliminación.

**No existe una situación en la que sea aceptable eliminar archivos sin confirmación previa.**

---

## Roadmap oficial de fases

El desarrollo sigue este roadmap. Ninguna fase debe implementar lo que corresponde a una fase posterior:

| Fase | Contenido |
|------|-----------|
| A | Estabilización y contrato (este documento) |
| B | Evaluaciones grupales + roster |
| C | Submissions + gradebook |
| D | Motor de alertas |
| E | Tareas automáticas docentes |
| F | Comunicaciones desde alertas |
| G | Resumen semanal conectado |
| H | Banco de preguntas + recursos |
| I | Reforzamiento automático |
| J | Quality checker pedagógico |
| K | Documentos institucionales conectados |

---

## Responsabilidad

Este contrato aplica a:
- Claude Code (claude-sonnet-4-6 o cualquier versión futura)
- Cursor / Antigravity
- Cualquier otro agente o desarrollador que trabaje sobre este repositorio

Fecha de creación: 2026-04-30
