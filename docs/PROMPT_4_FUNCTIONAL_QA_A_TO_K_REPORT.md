# PROFEA — Reporte QA Funcional Local A→K (PROMPT 4)

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit validado:** `6457a47`  
**Servidor:** `npm run dev` — `localhost:3000`

---

## 1. Preflight

| Ítem | Valor |
|------|-------|
| Rama | `main` |
| Commit inicial | `6457a47` — working tree limpio |
| Working tree | Limpio |
| `.env.local` trackeado | No ✅ |
| `supabase/.temp/` trackeado | No ✅ |
| `.env.example` trackeado | Sí ✅ (solo placeholders, verificado) |
| `docs/REPORTS_GEMINI_MODEL_FIX.md` aparece en grep GEMINI | Solo por nombre de archivo — 0 credenciales reales ✅ |

---

## 2. Variables locales

| Variable | Estado | Observación |
|----------|--------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | SET (40 chars) | ✅ |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | SET (208 chars) | ✅ JWT válido |
| `SUPABASE_SERVICE_ROLE_KEY` | SET (219 chars) | ✅ JWT válido |
| `DATABASE_URL` | SET (87 chars) | ⚠️ Conexión directa (`db.*.supabase.co`, puerto 5432). Funcional en local. En Vercel usar Pooler. |
| `GEMINI_API_KEY` | SET (39 chars) | ✅ |
| `MP_ACCESS_TOKEN` | SET (18 chars) | ⚠️ Longitud corta — posiblemente credencial TEST de Mercado Pago |
| `APP_URL` | SET (21 chars) | ✅ `http://localhost:3000` |

---

## 3. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 33 rutas compiladas, sin errores |

---

## 4. Rutas automáticas (curl)

| Ruta | HTTP | Estado | Observación |
|------|------|--------|-------------|
| `/` | 307 | ✅ | Redirect a `/app` — correcto |
| `/app` | 200 | ✅ | Dashboard público |
| `/conoce-profea` | 200 | ✅ | Landing estática |
| `/login` | 200 | ✅ | |
| `/forgot-password` | 200 | ✅ | |
| `/reset-password` | 200 | ✅ | |
| `/app/cursos` | 200 | ✅ | |
| `/app/evaluaciones` | 200 | ✅ | |
| `/app/alertas` | 200 | ✅ | |
| `/app/pendientes` | 200 | ✅ | |
| `/app/comunicaciones` | 200 | ✅ | |
| `/app/resumen-semanal` | 200 | ✅ | |
| `/app/banco-preguntas` | 200 | ✅ | |
| `/app/recursos` | 200 | ✅ | |
| `/app/reforzamiento` | 200 | ✅ | |
| `/app/revision-pedagogica` | 200 | ✅ | |
| `/app/documentos-institucionales` | 200 | ✅ | |
| `/app/informes` | 200 | ✅ | |
| `/app/evaluar` | 200 | ✅ | |

**19/19 rutas correctas.** Sin ningún 404 ni 500.

---

## 5. Logs de startup

| Log | Severidad | Interpretación |
|-----|-----------|---------------|
| `⚠ middleware file convention is deprecated` | LOW | Warning de Next.js sobre nombre de archivo proxy — no afecta funcionalidad |
| Sin `[AI_CHECKPOINTER_ERROR]` | ✅ | Fix de overlay funcionando |
| Sin `[AI_CHECKPOINTER_FALLBACK]` en startup | ✅ | Checkpointer lazy — se inicializa al primer request IA |
| Sin `ENOTFOUND` en startup | ✅ | |
| Sin errores de Supabase URL/Key | ✅ | |
| Sin `[AUTH_*]` errors | ✅ | |

---

## 6. Checklist funcional manual

**Estado:** Las fases automatizables (rutas, build, logs) están completadas. Las siguientes pruebas requieren interacción con navegador. El servidor está activo en `http://localhost:3000`.

### 6.1 Auth

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| AUTH-1 | Abrir `/login` | ✅ (200 curl) | Verificar UI y formulario |
| AUTH-2 | Login con cuenta válida | ⏳ PENDING | Ejecutar manualmente |
| AUTH-3 | Logout | ⏳ PENDING | Ejecutar manualmente |
| AUTH-4 | Forgot password | ⏳ PENDING | Verificar si llega correo |
| AUTH-5 | Link reset abre `/reset-password` | ⏳ PENDING | Verificar URL en correo |
| AUTH-6 | Cambiar password | ⏳ PENDING | Verificar redirección a `/login?reset=success` |
| AUTH-7 | Login con password nuevo | ⏳ PENDING | Verificar acceso |

### 6.2 Exploración pública sin sesión

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| PUB-1 | Abrir `/app` en incógnito | ⏳ PENDING | Verificar banner demo sin datos |
| PUB-2 | Ir a `/app/cursos` sin sesión | ⏳ PENDING | Verificar sin datos privados |
| PUB-3 | Click acción protegida | ⏳ PENDING | Debe abrir `AuthRequiredDialog` |
| PUB-4 | Revisar consola | ⏳ PENDING | Sin `nativeButton` error ni overlay crítico |

### 6.3 Flujo A→G base

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| AG-1 | Crear curso "QA Local" | ⏳ PENDING | `/app/cursos` → Añadir Curso |
| AG-2 | Agregar alumno "QA Uno" | ⏳ PENDING | En detalle del curso |
| AG-3 | Agregar alumno "QA Dos" | ⏳ PENDING | En detalle del curso |
| AG-4 | Crear evaluación "QA Matemática" | ⏳ PENDING | `/app/evaluaciones` |
| AG-5 | Ver roster automático | ⏳ PENDING | Ambos alumnos deben aparecer |
| AG-6 | Marcar alumno ausente | ⏳ PENDING | Estado debe persistir |
| AG-7 | Sincronizar gradebook | ⏳ PENDING | Botón en gradebook |
| AG-8 | Detectar alertas | ⏳ PENDING | Botón en evaluación |
| AG-9 | Ver alertas | ⏳ PENDING | `/app/alertas` |
| AG-10 | Generar pendientes desde alertas | ⏳ PENDING | `/app/pendientes` |
| AG-11 | Redactar comunicación | ⏳ PENDING | Desde alerta o tarea |
| AG-12 | Generar resumen semanal | ⏳ PENDING | `/app/resumen-semanal` |
| AG-13 | Generar narrativa IA | ⏳ PENDING | Botón en resumen |
| AG-14 | Marcar revisado | ⏳ PENDING | Estado cambia |

### 6.4 Fase H — Banco y recursos

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| H-1 | Crear pregunta manual | ⏳ PENDING | `/app/banco-preguntas` |
| H-2 | Generar pregunta IA | ⏳ PENDING | Si falla con 429 → WARNING cuota, no bug |
| H-3 | Crear recurso manual | ⏳ PENDING | `/app/recursos` |
| H-4 | Generar recurso IA | ⏳ PENDING | Si falla con 429 → WARNING cuota |

### 6.5 Fase I — Reforzamiento

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| I-1 | Abrir `/app/reforzamiento` | ✅ (200 curl) | Ver si carga con datos o estado vacío |
| I-2 | Crear sugerencia manual | ⏳ PENDING | |
| I-3 | Generar sugerencia IA | ⏳ PENDING | |
| I-4 | Cambiar estado a revisado | ⏳ PENDING | |
| I-5 | Cambiar estado a aplicado | ⏳ PENDING | |

### 6.6 Fase J — Quality Checker

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| J-1 | Abrir `/app/revision-pedagogica` | ✅ (200 curl) | |
| J-2 | Pegar texto de prueba | ⏳ PENDING | Ver texto de prueba J más abajo |
| J-3 | Ejecutar revisión IA | ⏳ PENDING | |
| J-4 | Ver hallazgos | ⏳ PENDING | |
| J-5 | Copiar versión mejorada | ⏳ PENDING | |

**Texto de prueba J:**
> Estimado apoderado, junto con saludar, informo que se ha observado una baja participación del estudiante durante las últimas clases. Se sugiere reforzar hábitos de estudio en casa y mantener comunicación con el colegio para apoyar su proceso.

### 6.7 Fase K — Documentos institucionales

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| K-1 | Abrir `/app/documentos-institucionales` | ✅ (200 curl) | |
| K-2 | Crear documento manual | ⏳ PENDING | |
| K-3 | Generar documento IA | ⏳ PENDING | |
| K-4 | Cambiar estado | ⏳ PENDING | |

### 6.8 Informes y evaluación asistida

| ID | Acción | Estado | Instrucción |
|----|--------|--------|-------------|
| REP-1 | Abrir `/app/informes` | ✅ (200 curl) | |
| REP-2 | Generar informe de alumno | ⏳ PENDING | Contexto: "Se observa participación irregular y requiere apoyo para mejorar hábitos de estudio." |
| REP-3 | Sin overlay crítico | ⏳ PENDING | Confirmar que no aparece overlay rojo |
| EVA-1 | Abrir `/app/evaluar` | ✅ (200 curl) | |
| EVA-2 | Ejecutar evaluación asistida IA | ⏳ PENDING | |

---

## 7. RLS

| Prueba | Estado | Instrucción |
|--------|--------|-------------|
| RLS-1 a RLS-6 | ⏳ PENDING MANUAL | Requiere segunda cuenta docente. Ver instrucciones sección 10 del PROMPT 4 |

---

## 8. Hallazgos detectados (fase automatizada)

| ID | Severidad | Módulo | Hallazgo | Recomendación |
|----|-----------|--------|----------|---------------|
| H-001 | LOW | Config | `middleware` deprecado (Next.js avisa renombrar a `proxy`) | Renombrar `middleware.ts` → `proxy.ts` cuando lo permita la versión de Next.js |
| H-002 | MEDIUM | Deploy | `DATABASE_URL` usa conexión directa, no Transaction Pooler | Para Vercel: cambiar a Pooler (puerto 6543) en variables de entorno |
| H-003 | MEDIUM | Deploy | `MP_ACCESS_TOKEN` longitud 18 chars — posible credencial TEST | Antes de activar billing real, usar credenciales de producción |
| H-004 | PENDING | Auth | Forgot password / reset flow — no verificado en UI | Pendiente prueba manual AUTH-4 a AUTH-7 |
| H-005 | PENDING | IA | Generación de informes — no verificado en UI | Pendiente prueba manual REP-2 |
| H-006 | PENDING | RLS | Aislamiento entre cuentas — no verificado | Pendiente prueba con segunda cuenta |

---

## 9. Resultado global (fase automatizada)

| Categoría | Conteo |
|-----------|--------|
| OK (automático) | 19 rutas, lint, tsc, build, logs limpios |
| WARNING | 2 (DATABASE_URL directo, MP_ACCESS_TOKEN corto) |
| ERROR/BLOCKER | 0 detectados automáticamente |
| PENDING MANUAL | Auth flow, flujo A→G, IA funcional, RLS |

---

## 10. Instrucciones de prueba manual

El servidor está activo en **http://localhost:3000**. Ejecutar en este orden:

### Paso 1 — Auth completo
1. Ir a http://localhost:3000/login
2. Login con tu cuenta docente
3. Confirmar que redirige a `/app`
4. Logout (botón en sidebar/menú)
5. Ir a http://localhost:3000/forgot-password
6. Ingresar email y enviar
7. Revisar correo → click en link de reset
8. Confirmar que abre `/reset-password` (no `/app`)
9. Cambiar contraseña → confirmar que redirige a `/login`
10. Login con la contraseña nueva

### Paso 2 — Exploración pública
1. Abrir ventana de incógnito
2. Ir a http://localhost:3000/app
3. Confirmar banner demo visible, sin datos privados
4. Hacer click en "Añadir Curso" o acción protegida → debe aparecer modal de auth

### Paso 3 — Flujo A→G
Ejecutar AG-1 a AG-14 en orden (ver checklist sección 6.3)

### Paso 4 — Funcionalidades IA
1. REP-2: Generar informe en `/app/informes`
2. EVA-2: Ejecutar evaluación en `/app/evaluar`
3. H-2: Generar pregunta en `/app/banco-preguntas`
4. J-3: Quality Checker con texto de prueba J
5. Registrar si aparece 429 (cuota Gemini) o error de modelo

### Paso 5 — Resultados a reportar
Copiar al siguiente prompt para cada prueba:
- `AUTH-X: ✅ OK / ⚠️ WARNING / ❌ ERROR — [descripción]`
- `AG-X: ✅ OK / ⚠️ WARNING / ❌ ERROR — [descripción]`
- `REP-2: ✅ OK / ⚠️ WARNING (MemorySaver) / ❌ ERROR — [mensaje exacto]`
- Texto exacto de cualquier error visible
- Líneas relevantes del terminal del servidor

---

## 11. Seguridad

| Ítem | Estado |
|------|--------|
| `.env.local` trackeado | No ✅ |
| `supabase/.temp/` trackeado | No ✅ |
| Credenciales en archivos trackeados | 0 ✅ |
| `.env.example` solo con placeholders | ✅ verificado |
