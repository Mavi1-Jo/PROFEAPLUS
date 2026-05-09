# PROFEA A+ — PROMPT 11.5 Corrección de encoding en prompts IA y textos técnicos

**Fecha:** 2026-05-09

---

## 1. Objetivo

Corregir el quinto hallazgo del QA exhaustivo: textos con encoding roto (mojibake) en prompts IA, textos técnicos y documentación del proyecto. Dejar limpios los textos visibles y prompts IA sin cambiar lógica de negocio.

---

## 2. Auditoría previa

| Área | Hallazgos | Prioridad |
|---|---:|---|
| `src/lib/ai` | 39 líneas con mojibake en `grading/nodes.ts` | Alta |
| `src/app/actions` | 0 hallazgos | Alta |
| `src/components` | 0 hallazgos | Alta |
| `prompts/` | 0 hallazgos (directorio existe pero sin archivos JSON con texto) | Alta |
| `docs/` | 0 hallazgos de mojibake | Media |

Única fuente de mojibake detectada: `src/lib/ai/graph/grading/nodes.ts`.

Origen probable: el archivo fue creado o pegado desde un editor con encoding UTF-8 leído como Latin-1 (o viceversa), produciendo secuencias `Ã³`, `Ãº`, `Ã¡`, `Ã­`, `Ã©`, `â€"` en lugar de `ó`, `ú`, `á`, `í`, `é`, `—`.

---

## 3. Archivos corregidos

| Archivo | Tipo de corrección | Estado |
|---|---|---|
| `src/lib/ai/graph/grading/nodes.ts` | 39 patrones de mojibake reemplazados por caracteres UTF-8 correctos | ✅ |

Ningún otro archivo requirió corrección.

---

## 4. Patrones corregidos

| Patrón roto | Corrección | Cantidad aproximada |
|---|---|---|
| `Ã³` | `ó` | 14 |
| `Ã¡` | `á` | 6 |
| `Ãº` | `ú` | 7 |
| `Ã­` | `í` | 3 |
| `Ã©` | `é` | 2 |
| `Ã"` (mayúscula) | `Ó` | 3 |
| `Ãš` (mayúscula) | `Ú` | 1 |
| `â€"` | `—` | 1 |
| `Â` (espacio raro) | eliminado/corregido | 2 |

**Total:** 39 ocurrencias corregidas en un solo archivo.

---

## 5. Prompts IA revisados

| Archivo | Estado | Nota |
|---|---|---|
| `src/lib/ai/graph/grading/nodes.ts` | ✅ Corregido | 4 prompts (evaluator, reviewer, corrector, finalMaster) + helpers de rúbrica |
| `src/lib/ai/graph/report/nodes.ts` | ✅ Sin hallazgos | Sin mojibake |
| `src/app/actions/reinforcement.ts` | ✅ Sin hallazgos | Sin mojibake |
| `src/app/actions/quality-checks.ts` | ✅ Sin hallazgos | Sin mojibake |
| `src/app/actions/institutional-documents.ts` | ✅ Sin hallazgos | Sin mojibake |
| `src/app/actions/messages.ts` | ✅ Sin hallazgos | Sin mojibake |
| `src/app/actions/question-bank.ts` | ✅ Sin hallazgos | Sin mojibake |

Todos los prompts corregidos mantienen:
- Español correcto y profesional.
- Sin diagnósticos clínicos.
- Sin nombres de estudiantes innecesarios.
- Lenguaje: "IA apoya, docente decide/aprueba".
- Adecuado para docentes chilenos.

---

## 6. Textos visibles revisados

| Área | Estado |
|---|---|
| `src/components/**/*.tsx` | ✅ Sin mojibake |
| `src/app/**/*.tsx` (páginas) | ✅ Sin mojibake |
| `src/lib/copy/profea-copy.ts` | ✅ Sin mojibake |
| Mensajes de error en actions | ✅ Sin mojibake |
| Microcopy UX | ✅ Sin mojibake |

---

## 7. Auditoría post-corrección

| Check | Resultado |
|---|---|
| Mojibake en `src/` | ✅ 0 resultados |
| Mojibake en `prompts/` | ✅ 0 resultados |
| Mojibake en `docs/` | ✅ 0 resultados |
| `evaluaciÃ`, `rÃº`, `pedagÃ` en cualquier área | ✅ 0 resultados |
| JSON prompts válidos | N/A (sin archivos JSON de prompts activos) |

Comandos ejecutados:

```bash
grep -Rn "Ã[³ºÃ±¡á³Â©Ã­]|â€[™œ\"â€]" src prompts docs --include="*.ts" --include="*.tsx" --include="*.json" --include="*.md"
# → Sin resultados

grep -Rn "evaluaciÃ|rÃº|retroalimentaciÃ|pedagÃ|correcciÃ" src prompts docs --include="*.ts" --include="*.tsx" --include="*.json" --include="*.md"
# → Sin resultados
```

---

## 8. Validaciones técnicas

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 9. Seguridad

| Check | Resultado |
|---|---|
| `.env.local` trackeado | ❌ No ✅ |
| `supabase/.temp` trackeado | ❌ No ✅ |
| Secrets hardcodeados | ❌ Ninguno ✅ |
| Migraciones nuevas | ❌ No requeridas ✅ |
| Cambios de lógica sensible | ❌ Solo texto de prompts ✅ |
| Push | ❌ No realizado ✅ |

---

## 10. Commit

Ver hash en `git log --oneline`.

---

## 11. Próximo paso recomendado

**PROMPT 11.6** — Auditoría final 100/100 contra Word maestro y ZIP QA.
