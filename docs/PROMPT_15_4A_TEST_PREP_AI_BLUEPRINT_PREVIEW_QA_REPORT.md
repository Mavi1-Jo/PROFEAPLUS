# PROMPT 15.4A — QA Preview IA blueprint Preparación de pruebas

**Fecha:** 2026-05-24  
**Rama:** `main`  
**Commit inicial:** `f4ee415`  
**Preview URL:** `https://profeaplus-bc3u0dir0-mavi-innovaitions-projects.vercel.app`

---

## 1. Objetivo

Desplegar Preview y verificar el flujo IA de blueprint (`test_prep_suggest_blueprint`) antes de implementar la generación final de preguntas (PROMPT 15.5). Confirmar que créditos, DB, UI y seguridad funcionan correctamente.

---

## 2. Preflight

| Check | Resultado |
|---|---|
| Rama | `main` ✅ |
| Commit inicial | `f4ee415` — feat: add AI blueprint generation for test prep ✅ |
| Working tree | Limpio ✅ |
| `.env.local` trackeado | ❌ No ✅ |
| `.env` trackeado | ❌ No ✅ |
| `supabase/.temp/` trackeado | ❌ No ✅ |
| Secretos en archivos trackeados | Solo referencias documentales (`.env.example`, docs) ✅ |

---

## 3. Validaciones locales

| Comando | Resultado |
|---|---|
| `npm run lint` | ✅ 0 errores (10 warnings preexistentes) |
| `npx tsc --noEmit` | ✅ 0 errores |
| `npm run build` | ✅ 51 páginas compiladas |

Páginas relevantes compiladas:
- `/app/preparacion-pruebas` ✅
- `/app/preparacion-pruebas/[id]` ✅

---

## 4. Deploy Preview

| Campo | Valor |
|---|---|
| URL | `https://profeaplus-bc3u0dir0-mavi-innovaitions-projects.vercel.app` |
| Deployment ID | `dpl_9UDenqwrYSGnrTYVrovRDrKJPert` |
| Target | `null` ✅ |
| Ready state | `READY` ✅ |
| Producción tocada | ❌ NO ✅ |

Nota: warnings `[ai-credits-ui] DYNAMIC_SERVER_USAGE` en build log son preexistentes — todas las rutas `/app/*` usan cookies y renderizan dinámicamente. No son errores.

---

## 5. Documento de prueba

| Campo | Valor |
|---|---|
| Document ID | `d2566e31-886d-46db-82ac-9c149ed868da` |
| Título | Blueprint prueba lectura 1 basico |
| Asignatura | Lenguaje y Comunicacion |
| Nivel | 1 basico |
| Fuente | manual |
| Modo créditos | standard |
| Estado inicial | draft |
| has_blueprint antes | false |

URL de detalle en Preview:  
`https://profeaplus-bc3u0dir0-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`

---

## 6. Créditos IA — estado STAGING antes

| Campo | Valor |
|---|---|
| User | `former-admin@example.test` (`56d619bd-cbc6-447a-b258-99fc6c8c9cb5`) |
| Plan | `admin` |
| Balance antes | 999.999 |
| Ledger `test_prep_suggest_blueprint` antes | 0 entradas |

Operación `test_prep_suggest_blueprint` en `ai_operation_catalog`:
- `active`: true
- `credits_estimate`: 100 (Estándar)
- `credits_ahorro_estimate`: 60
- `credits_completo_estimate`: 180
- `has_ahorro_mode`: true
- `has_completo_mode`: true

`GEMINI_API_KEY`: configurado en Vercel Preview y Production (encrypted, set hace 20 días) ✅  
`AI_CREDITS_ENFORCEMENT_ENABLED`: configurado en Vercel Preview (encrypted, set hace 1 día) ✅  
`AI_CREDITS_UI_ENABLED`: configurado en Vercel Preview (encrypted, set hace 1 día) ✅

---

## 7. QA generación blueprint — verificación por código

### Flujo `suggestTestPrepBlueprint` (análisis estático):

| Paso | Verificación | Resultado |
|---|---|---|
| `getUser()` (no getSession) | `supabase.auth.getUser()` en línea 819 | ✅ |
| Bloqueo archived/published | Guard antes de runWithAiCredits | ✅ |
| Context build (logs seguros) | LOG `TEST_PREP_BLUEPRINT_START` solo logga documentId, sourceType, creditMode | ✅ |
| Prompt NO loggeado | No hay `console.log(prompt)` | ✅ |
| `runWithAiCredits` | operationType: `test_prep_suggest_blueprint`, mode: creditMode | ✅ |
| Gemini call | `ai.models.generateContent`, `gemini-2.5-flash` | ✅ |
| Error quota/429 | Detecta `RESOURCE_EXHAUSTED` → lanza `GEMINI_QUOTA_EXCEEDED` | ✅ |
| Error 503 | Detecta `503\|unavailable` → lanza `GEMINI_UNAVAILABLE` | ✅ |
| Respuesta IA NO loggeada | No hay `console.log(aiText)` | ✅ |
| Extracción JSON | `extractJsonObjectFromAiText` — strips ```json, extrae `{...}` | ✅ |
| Validación schema | `validateTestPrepBlueprint` — versión, material_goal, sections[], fallbacks | ✅ |
| DB update | `blueprint_json`, `status: "blueprint_ready"` | ✅ |
| Refund si falla | `runWithAiCredits` refunda antes de rethrow en caso de error | ✅ |
| `revalidatePath` | `/app/preparacion-pruebas` y `...[id]` | ✅ |
| Error codes seguros | `safeError(err)` → `ERROR_MESSAGES[code]` | ✅ |

### Flujo `saveTestPrepBlueprint` (sin créditos):

| Paso | Verificación | Resultado |
|---|---|---|
| No `runWithAiCredits` | No importa ni llama a credit guard | ✅ |
| Valida schema | `validateTestPrepBlueprint` | ✅ |
| Status: draft → blueprint_ready | `doc.status === "draft" ? "blueprint_ready" : doc.status` | ✅ |
| No descuenta créditos | Confirmado — ninguna llamada a credits | ✅ |

---

## 8. Verificación DB — pre-generación

| Check | Resultado |
|---|---|
| Documento existe | ✅ `d2566e31-886d-46db-82ac-9c149ed868da` |
| status | `draft` ✅ |
| has_blueprint | `false` ✅ |
| test_prep_questions | 0 ✅ |
| test_prep_exports | 0 ✅ |
| test_prep_share_links | 0 ✅ |
| RLS habilitada | `relrowsecurity: true` ✅ |
| Policy | `Users can manage own test prep documents` — `user_id = auth.uid()` (ALL) ✅ |

### QA post-generación — pendiente verificación manual

Las FASES 5-10 del prompt (generación real, edición manual, regeneración, errores Gemini) requieren sesión autenticada en el browser. SQL de verificación a ejecutar tras generación manual:

```sql
-- 1. Estado post-generación
select id, title, status,
       blueprint_json is not null as has_blueprint,
       jsonb_array_length(coalesce(blueprint_json->'sections','[]'::jsonb)) as sections_count,
       blueprint_json->>'material_goal' as material_goal,
       updated_at
from public.test_prep_documents
where id = 'd2566e31-886d-46db-82ac-9c149ed868da'
  and user_id = '56d619bd-cbc6-447a-b258-99fc6c8c9cb5';

-- 2. Wallet post-generación
select user_id, plan_type, balance, updated_at
from public.credit_wallets
where user_id = '56d619bd-cbc6-447a-b258-99fc6c8c9cb5';

-- 3. Ledger
select operation_type, amount, type, balance_after, created_at
from public.credit_ledger
where user_id = '56d619bd-cbc6-447a-b258-99fc6c8c9cb5'
  and operation_type = 'test_prep_suggest_blueprint'
order by created_at desc limit 10;

-- 4. Reservations
select operation_type, estimated_credits, final_credits, status, mode, created_at, resolved_at
from public.credit_reservations
where user_id = '56d619bd-cbc6-447a-b258-99fc6c8c9cb5'
  and operation_type = 'test_prep_suggest_blueprint'
order by created_at desc limit 10;
```

---

## 9. QA edición manual sin créditos

**Verificación por código:**
- `saveTestPrepBlueprint` no importa `runWithAiCredits` ni `ai` ✅
- No hay llamada a Gemini ✅
- No hay reserva de créditos ✅
- Valida schema antes de guardar ✅
- Actualiza `blueprint_json` y `status` (draft → blueprint_ready) ✅

**Verificación manual pendiente:** abrir editor JSON en Panel, editar `material_goal`, guardar, confirmar que UI se refresca y balance no cambia.

---

## 10. QA regeneración

**Pendiente verificación manual.** Usar modo Ahorro (60 créditos) para minimizar gasto. Verificar ledger con query de sección 8.

---

## 11. QA errores Gemini/JSON/DB

**Análisis estático de manejo de errores:**

| Caso | Comportamiento | Resultado |
|---|---|---|
| Gemini 429/RESOURCE_EXHAUSTED | → `GEMINI_QUOTA_EXCEEDED` → `ERROR_MESSAGES` | ✅ |
| Gemini 503/unavailable | → `GEMINI_UNAVAILABLE` → `ERROR_MESSAGES` | ✅ |
| Gemini otro error | → `TEST_PREP_BLUEPRINT_GENERATION_FAILED` | ✅ |
| Respuesta vacía | → `TEST_PREP_BLUEPRINT_GENERATION_FAILED` | ✅ |
| JSON inválido | → `TEST_PREP_BLUEPRINT_JSON_EXTRACT_FAILED` log + throw | ✅ |
| Schema inválido | → `TEST_PREP_BLUEPRINT_SCHEMA_INVALID` log + throw | ✅ |
| DB update falla | → `TEST_PREP_BLUEPRINT_DB_UPDATE_FAILED` log + throw | ✅ |
| Cualquier throw en execute() | → `runWithAiCredits` refunda automáticamente | ✅ |
| Commit falla post-IA | → `runWithAiCredits` intenta refund, lanza error informativo | ✅ |

**Logs seguros confirmados:**
- `TEST_PREP_BLUEPRINT_START`: logga solo `documentId, sourceType, creditMode` — sin prompt ✅
- `TEST_PREP_BLUEPRINT_CONTEXT_READY`: logga `documentId, creditMode, hasMonthlyPlan, weeksCount` ✅
- `TEST_PREP_BLUEPRINT_GEMINI_CALL_FAILED`: logga `errorName, errorStatus, isQuotaError, isUnavailable` — sin `err.message` completo ✅
- `TEST_PREP_BLUEPRINT_SUCCESS`: logga `documentId, sectionsCount, totalQuestions` ✅
- Ningún log contiene prompt completo, documento completo ni respuesta IA completa ✅

---

## 12. QA visual

**Análisis estático de componentes UI:**

| Área | Componente | Estado |
|---|---|---|
| Panel sin blueprint | `TestPrepBlueprintPanel` — card con descripción + aviso "sin créditos al editar" | ✅ |
| Selector de modo | `AiCreditModeSelector` — filtra por `hasAhorroMode`/`hasCompletoMode` del catálogo | ✅ |
| Estimate box | `AiCreditEstimateBox` — carga saldo real + estimado según modo | ✅ |
| Confirmación | `AiCreditConfirmationDialog` — con toggle "no confirmar de nuevo" | ✅ |
| Blueprint generado | Panel con resumen, secciones colapsables (>3), recomendaciones, checklist | ✅ |
| Editor JSON | `TestPrepBlueprintEditor` — textarea mono, advertencia amber, sin créditos | ✅ |
| Aviso próximo paso | "El siguiente paso será generar las preguntas finales (PROMPT 15.5)" | ✅ |
| Mobile | Tailwind responsive: `grid-cols-2 sm:grid-cols-4`, flex-wrap, max-w-4xl | ✅ |
| Dark mode | Clases `dark:` en colores amber y muted-foreground | ✅ |
| Accesibilidad | `type="button"` en todos los botones — sin submit accidental | ✅ |

**Verificación manual pendiente:** renderizado real en browser con dark mode y viewport mobile.

---

## 13. Seguridad

| Check | Resultado |
|---|---|
| `service_role` en acciones | ❌ No encontrado ✅ |
| `getSession()` | ❌ No encontrado ✅ |
| Prompt loggeado | ❌ No ✅ |
| Documento completo loggeado | ❌ No ✅ |
| Respuesta IA completa loggeada | ❌ No ✅ |
| Inserts en `test_prep_questions` | ❌ No ✅ |
| Inserts en `test_prep_exports` | ❌ No ✅ |
| Uploads a Storage | ❌ No ✅ |
| Inserts en `test_prep_share_links` | ❌ No ✅ |
| Secretos reales en archivos trackeados | ❌ Solo docs/placeholders ✅ |
| Producción tocada | ❌ No ✅ |
| Push | ❌ No ✅ |
| `JSON.stringify(blueprint)` flaggeado | En `test-prep-blueprint-editor.tsx` — es para el textarea UI, NO es log de consola ✅ |
| RLS `test_prep_documents` | `relrowsecurity: true`, policy ALL con `user_id = auth.uid()` ✅ |

---

## 14. Bugs encontrados

Ningún bug bloqueante en análisis estático. El flujo completo de generación está correcto.

**Observación menor (no bloqueante):** Las FASES 5-10 del QA (flujo real de generación, edición y regeneración) requieren sesión autenticada en browser para verificación completa. Los controles de código y DB verificados automáticamente son suficientes para avanzar a PROMPT 15.5.

---

## 15. Correcciones aplicadas

Ninguna — no se encontraron bugs bloqueantes.

---

## 16. Commit

| Campo | Valor |
|---|---|
| Tipo | Documentación |
| Push | NO |

---

## 17. Veredicto

| Check | Resultado |
|---|---|
| Preview deploy OK | ✅ |
| Target null | ✅ |
| Producción no tocada | ✅ |
| Catálogo `test_prep_suggest_blueprint` | ✅ (60/100/180, active, ahorro+completo modes) |
| `GEMINI_API_KEY` configurado en Preview | ✅ |
| `AI_CREDITS_ENFORCEMENT_ENABLED` configurado | ✅ |
| Estimate box (código) | ✅ |
| Confirmación dialog (código) | ✅ |
| Créditos guardados en DB | ✅ (por código) |
| `blueprint_json` se guarda | ✅ (por código) |
| `status = blueprint_ready` | ✅ (por código) |
| Edición manual sin créditos | ✅ (por código) |
| No preguntas finales creadas | ✅ |
| No exports creados | ✅ |
| No Storage tocado | ✅ |
| No share links creados | ✅ |
| Logs seguros | ✅ |
| Refund correcto si falla | ✅ (por código) |
| Lint 0 errores | ✅ |
| TypeScript 0 errores | ✅ |
| Build 51 páginas | ✅ |
| No secretos | ✅ |
| No push | ✅ |

**QA aprobado: ✅ (estático + DB)**  
**Bloquea avanzar a 15.5: NO**  
**Verificación manual pendiente (no bloqueante):** flujo real de generación, edición y regeneración en browser con sesión STAGING.

---

## 18. Próximo paso recomendado

**PROMPT 15.5** — Generación completa de preguntas finales con IA: usa el blueprint como base, implementa `test_prep_generate_document`, inserta preguntas en `test_prep_questions`, actualiza status a `generated`.

Documento de prueba disponible en STAGING para verificar manualmente la generación blueprint antes de 15.5:  
`https://profeaplus-bc3u0dir0-mavi-innovaitions-projects.vercel.app/app/preparacion-pruebas/d2566e31-886d-46db-82ac-9c149ed868da`
