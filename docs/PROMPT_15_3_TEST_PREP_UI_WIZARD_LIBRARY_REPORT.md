# PROMPT 15.3 — UI Wizard, Biblioteca y Navegación — Preparación de Pruebas

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Estado:** ✅ Completado — Lint 0 errores, TS 0 errores, Build ✅ 51 páginas

---

## Resumen ejecutivo

Implementación completa de la interfaz de usuario del módulo de Preparación de Pruebas: wizard de creación de 4 pasos, biblioteca de materiales, página de detalle, y actualización de navegación en sidebar desktop y mobile nav.

---

## Archivos creados

| Archivo | Tipo | Descripción |
|---|---|---|
| `src/components/test-prep/test-prep-wizard.tsx` | Client Component | Wizard 4 pasos de creación |
| `src/components/test-prep/test-prep-document-card.tsx` | Client Component | Tarjeta con acciones inline |
| `src/components/test-prep/test-prep-document-list.tsx` | Server Component | Lista/grid de materiales |
| `src/components/test-prep/test-prep-empty-state.tsx` | Server Component | Estado vacío con ancla al wizard |
| `src/components/test-prep/test-prep-status-badge.tsx` | Server Component | Badge de estado + constantes de etiquetas |
| `src/app/app/preparacion-pruebas/page.tsx` | Page (Server) | Biblioteca + wizard + auth gate |
| `src/app/app/preparacion-pruebas/[id]/page.tsx` | Page (Server) | Detalle del material |

---

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `src/app/actions/test-prep.ts` | Añadido `difficulty` a `TestPrepDocumentSummary` y al SELECT de `getTestPrepDocuments` |
| `src/components/app-sidebar.tsx` | Añadido `FileQuestion` import + item "Preparación de pruebas" al grupo `materiales` |
| `src/components/mobile-nav-drawer.tsx` | Mismo cambio de navegación que sidebar |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado con estado PROMPT 15.3 |

---

## Diseño del wizard (4 pasos)

### Paso 1 — Fuente del material
- Toggle radio visual: `manual` vs `monthly_plan`
- Si `monthly_plan`: select de planificación activa del usuario → multi-select de semanas (hasta 6, con toggle visual)
- Auto-rellena `subject`, `level`, `course_id` desde la planificación seleccionada

### Paso 2 — Curso y asignatura
- Select de curso del usuario (opcional)
- Input asignatura (requerido, 2-120 chars)
- Input nivel/grado (opcional, auto-rellena desde curso o plan)
- Input título del material (requerido, 3-160 chars)

### Paso 3 — Contenidos y preguntas
- Textarea contenidos (hasta 6000 chars; label cambia si fuente es `monthly_plan`)
- Textarea objetivo de aprendizaje (opcional, hasta 2000 chars)
- Toggle buttons para tipos de pregunta (11 tipos, al menos 1 obligatorio, sin Checkbox component)
- Radio visual para dificultad (fácil / mixta / difícil)
- Inputs numéricos opcionales: N° preguntas (1-80), Puntaje total (1-200)
- Radio visual para modo IA (ahorro / estándar / completo)
- Toggle switch inline para incluir respuestas

### Paso 4 — Revisión y creación
- Tabla resumen de todos los campos seleccionados
- Bloque informativo sobre el flujo post-creación
- Botón "Crear material" → `createTestPrepDocument()` → redirect a `/app/preparacion-pruebas/[id]`

---

## Patrones de implementación

### Auth gate
```tsx
const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
const [authDialogOpen, setAuthDialogOpen] = useState(false);

function requireAuth(): boolean {
  if (isAuthLoading) { toast.info("..."); return false; }
  if (!isAuthenticated) { setAuthDialogOpen(true); return false; }
  return true;
}
```

### Navegación entre pasos
- `goNext()` valida el paso actual antes de avanzar
- `handleSubmit()` re-valida todos los pasos antes de crear
- `window.scrollTo({ top: 0, behavior: "smooth" })` al cambiar paso

### Confirmación inline (TestPrepDocumentCard)
- Sin AlertDialog — confirmación con divs amber/red con botones Cancelar/Confirmar
- Estado local `confirmDelete` y `confirmArchive` gestionado con `useState`

---

## Corrección detectada en test-prep.ts

`TestPrepDocumentSummary` no incluía `difficulty`, pero `TestPrepDocumentCard` lo necesita para mostrar el badge de dificultad. Añadido `difficulty` al Pick type y al SELECT de `getTestPrepDocuments`.

---

## Secciones "próximamente" en página de detalle

- Generación de preguntas con IA → PROMPT 15.4
- Exportación DOCX/PDF → PROMPT 15.6
- Links compartidos → PROMPT 15.7

---

## Validación técnica

```
npm run lint   → 0 errores (10 warnings pre-existentes)
npx tsc --noEmit → 0 errores
npm run build  → ✅ 51 páginas compiladas correctamente
```

Grep de seguridad (`dangerouslySetInnerHTML`, `eval(`, `innerHTML`) — sin resultados en archivos nuevos.

---

## Próximos pasos

- **PROMPT 15.4:** IA — sugerencia de blueprint de preguntas
- **PROMPT 15.5:** IA — generación completa del documento
- **PROMPT 15.6:** Exportación DOCX/PDF
- **PROMPT 15.7:** Share links
- **PROMPT 15.8:** Integraciones (desde planificación mensual)
- **PROMPT 15.9:** QA Preview STAGING
