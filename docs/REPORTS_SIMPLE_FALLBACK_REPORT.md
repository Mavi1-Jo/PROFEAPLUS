# PROFEA — Reporte PROMPT 6: Informes IA estables con fallback simple

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit:** ver sección 9

---

## 1. Problema encontrado

El módulo de informes (`/app/informes`) tenía a LangGraph + PostgresSaver/MemorySaver como **única ruta de generación**. Los errores reales registrados en producción incluían:

- `getaddrinfo ENOTFOUND db.*.supabase.co` — DATABASE_URL apunta a conexión directa en Vercel
- `password authentication failed for user "postgres"` — credenciales incorrectas en pooler
- `connection terminated` / `timeout` — inestabilidad de red en serverless
- `429 Too Many Requests` — cuota Gemini agotada
- Cuando MemorySaver era activado como fallback del checkpointer, el flujo HITL (Human-In-The-Loop) fallaba silenciosamente en producción porque Vercel crea instancias serverless nuevas entre calls, perdiendo el estado del thread

El catch block existente devolvía errores claros pero no tenía recuperación automática.

---

## 2. Estrategia seleccionada

**Opción B — LangGraph primero, fallback simple ante error de infraestructura:**

```
runReportAgent()
  ├─ consumeUsageOrThrow()  ← límite verificado UNA VEZ
  ├─ try: LangGraph avanzado (HITL, multi-agente)
  │    ├─ Éxito → recordUsageEvent(mode: "advanced") → yield completed
  │    └─ Error infra + nueva generación + enrichedParams disponibles
  │         → console.warn [REPORT_ADVANCED_FALLBACK]
  │         → yield "Usando modo de generación estable..."
  │         → (fall through)
  ├─ Simple fallback (solo si LangGraph falló por infra en nueva generación)
  │    ├─ generateSimpleStudentReport() via @google/genai directo
  │    ├─ recordUsageEvent(mode: "simple")
  │    └─ yield completed
  └─ Error Gemini (429, API key, modelo) → yield error claro al usuario
```

---

## 3. Modo simple

La función `generateSimpleStudentReport()` en `src/app/actions/report.ts`:

- **Sin LangGraph** — llama `@google/genai` directamente
- **Sin checkpointer** — sin PostgresSaver ni MemorySaver
- **Sin HITL** — generación single-shot
- Modelo: `gemini-2.5-flash`
- Prompt estructurado en 6 secciones (síntesis, evidencia, fortalezas, aspectos a reforzar, acciones, seguimiento)
- Recibe los mismos `enrichedParams` que el modo avanzado (curso, alumno, estilo del profesor, contexto)
- Temperatura: 0.7
- No expone datos sensibles en logs

---

## 4. Modo avanzado

El flujo LangGraph se mantiene intacto:
- `getReportGraph()` con lazy compilation y `ensureSetup()`
- HITL con `interruptBefore: ["finalMaster"]`
- Ciclo redactor → revisor → corrector → maestro final
- Funciona con PostgresSaver (DATABASE_URL Pooler) o MemorySaver como fallback del checkpointer
- HITL solo funciona correctamente con PostgresSaver (estado persistente entre invocaciones serverless)

---

## 5. Errores cubiertos

| Error | Manejo |
|-------|--------|
| `ENOTFOUND` / `ECONNREFUSED` | Infra error → fallback simple |
| `timeout` / `connection terminated` | Infra error → fallback simple |
| `password authentication failed` | Infra error → fallback simple |
| Sesión HITL expirada (resume sin estado) | `[REPORT_SESSION_LOST]` + error claro al usuario |
| 429 Too Many Requests (Gemini) | Error claro: "límite temporal de IA" |
| API key inválida | Error claro: "Revisa GEMINI_API_KEY" |
| Modelo no encontrado (404) | Error claro: "modelo no disponible" |
| Sin autenticación | Error claro: "Inicia sesión" |
| Plan agotado | Error claro: mensaje del helper |
| Datos de entrada inválidos | Error claro: "Verifica curso y tipo" |
| Error Gemini en modo simple | Error claro mapeado |

---

## 6. Límites de uso IA

| Comportamiento | Estado |
|----------------|--------|
| Verificación antes de cualquier IA | ✅ `consumeUsageOrThrow()` al inicio |
| Un solo registro por generación | ✅ `recordUsageEvent()` solo en éxito (avanzado o simple) |
| Sin doble registro si hay fallback | ✅ `return` después de avanzado exitoso; simple solo registra si llega a completar |
| Meta incluida en registro | ✅ `{ mode: "advanced" \| "simple", model: "gemini-2.5-flash" }` |
| Patrón: `consumeUsageOrThrow` + `recordUsageEvent` | ✅ Correcto (consistente con otros módulos) |

---

## 7. Guardado del informe

Los informes se guardan en la tabla `documents`:
- Tabla: `public.documents` (migración `20260307000002_documents.sql`)
- Columnas: `user_id`, `course_id`, `student_id`, `doc_type`, `output_text`
- El guardado es **manual** — el docente hace click en "Guardar" en el wizard
- La función `saveDocument()` en `src/app/actions/documents.ts` no fue modificada
- El modo simple genera `{ body: text }` compatible con la estructura que el wizard espera (`draft.body`)

---

## 8. Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `src/app/actions/report.ts` | Refactor completo: helpers de error, `generateSimpleStudentReport()`, `consumeUsageOrThrow`, fallback infra, detección de sesión expirada |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado: informes estabilizados, fallback simple documentado |
| `docs/REPORTS_SIMPLE_FALLBACK_REPORT.md` | Este archivo |

**No modificados:**
- `src/lib/ai/graph/checkpointer.ts` — ya tiene manejo correcto de infra
- `src/lib/ai/graph/report/workflow.ts` — lazy compilation correcta
- `src/lib/ai/graph/report/nodes.ts` — modelo correcto
- `src/components/reports/report-wizard.tsx` — compatible con modo simple
- `src/app/actions/documents.ts` — guardado sin cambios

---

## 9. Validaciones

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 33 rutas compiladas |
| `grep assertWithinPlanLimit report.ts` | ✅ 0 — eliminado, reemplazado por `consumeUsageOrThrow` |
| `grep "console.error.*DATABASE_URL" src/` | ✅ 0 — sin secretos en logs |
| `grep "generate_report" src/app/actions src/lib` | ✅ 3 referencias correctas en report.ts |
| `grep "REPORT_ADVANCED_FALLBACK\|REPORT_GENERATION_ERROR\|REPORT_SESSION_LOST" src/` | ✅ 4 referencias, todas en report.ts |

---

## 10. Seguridad

| Ítem | Estado |
|------|--------|
| `.env.local` trackeado | No ✅ |
| `supabase/.temp/` trackeado | No ✅ |
| Secretos hardcodeados | 0 ✅ |
| DATABASE_URL en logs | 0 ✅ |
| Stack trace al usuario | 0 ✅ — `mapReportUserError()` mapea todos los errores |
| Prompt con datos sensibles en logs | 0 ✅ — solo `safeErrorInfo()` (nombre + mensaje) |

---

## 11. Riesgos pendientes

| Riesgo | Mitigación actual | Pendiente |
|--------|------------------|-----------|
| HITL falla con MemorySaver en producción | Mensaje de sesión expirada claro | Configurar DATABASE_URL con Pooler en Vercel |
| Cuota Gemini agotada (simple mode) | Mensaje claro al usuario | Monitorear uso en Google AI Studio |
| DATABASE_URL con conexión directa en Vercel | Documentado en ENVIRONMENT_SETUP.md | Usuario debe cambiar a Pooler port 6543 |

---

## 12. Próximo paso recomendado

**PROMPT 7 — Health Check interno de configuración y servicios críticos**

Implementar un endpoint o función de diagnóstico que verifique:
- `DATABASE_URL` válida y accesible (Pooler vs Directo)
- `GEMINI_API_KEY` configurada y funcional
- Checkpointer activo (PostgresSaver vs MemorySaver)
- Conexión Supabase
- Estado general del sistema en `/app` o endpoint `/api/health`
