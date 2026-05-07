# PROFEA — Reporte PROMPT 7: Health Check interno del sistema

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit:** ver sección 8

---

## 1. Objetivo

Implementar un diagnóstico interno seguro que permita verificar el estado de configuración y servicios críticos de PROFEA antes de piloto o deploy, sin exponer secretos.

---

## 2. Checks implementados

| Check | ID | Estados posibles | Expone secreto |
|-------|----|-----------------|----------------|
| Supabase URL | `supabase_url` | OK / WARNING / ERROR | No — solo host redactado |
| Supabase Anon Key | `supabase_anon_key` | OK / WARNING / ERROR | No — solo longitud |
| Auth / Sesión | `supabase_auth` | OK / ERROR | No — solo 8 chars de user.id |
| Supabase DB (lectura) | `supabase_db` | OK / WARNING / ERROR | No |
| DATABASE_URL (LangGraph) | `database_url` | OK / WARNING / ERROR / SKIPPED | No — host parcial, sin password |
| Checkpointer LangGraph | `checkpointer` | OK / WARNING | No |
| Gemini API Key | `gemini_key` | OK / WARNING / ERROR | No — solo longitud |
| Mercado Pago | `mercadopago` | OK / WARNING | No — solo longitud y prefijo TEST |
| Rutas críticas | `critical_routes` | OK / WARNING / ERROR / SKIPPED | No |
| Límites IA (usage.ts) | `usage_helpers` | OK / WARNING / ERROR / SKIPPED | No |

---

## 3. Archivos creados/modificados

| Archivo | Cambio |
|---------|--------|
| `src/app/actions/system-health.ts` | Creado — server action con todos los health checks |
| `src/app/app/diagnostico/page.tsx` | Creado — página protegida con UI de diagnóstico |
| `src/app/app/layout.tsx` | Modificado — agregada entrada "Diagnóstico" con icono Activity |
| `src/lib/ai/graph/checkpointer.ts` | Modificado — agregada `getCheckpointerModeHint()` |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado |
| `docs/SYSTEM_HEALTH_CHECK_REPORT.md` | Este archivo |

---

## 4. Cómo se protege de exponer secretos

### Funciones de redacción

```typescript
// Muestra solo longitud, nunca el valor
function redactLength(value: string | undefined | null): string {
  if (!value) return "MISSING";
  return `${value.length} caracteres`;
}

// Muestra host parcialmente redactado, sin password ni usuario completo
function redactUrlHost(rawUrl: string): string {
  const u = new URL(rawUrl);
  // Solo muestra: pabl...zxm.supabase.co
  // Nunca: usuario, password, path completo
}
```

### DATABASE_URL

La URL se parsea con `new URL()`. Se extraen y muestran:
- `host` (parcialmente redactado)
- `port`

**Nunca se muestra:** password, username completo, path con credenciales.

### Variables de entorno

Ninguna variable se imprime completa. Solo se verifica:
- Existencia (`!value`)
- Longitud (`value.length`)
- Prefijos no sensibles (`TEST-` en MP_ACCESS_TOKEN)
- Formato de URL sin credenciales

### Logs

No se usan `console.log(process.env.*)` en ningún lugar del health check.

---

## 5. Estados posibles por check

| Estado | Significado |
|--------|-------------|
| `ok` | Configuración correcta para producción |
| `warning` | Funciona pero hay algo a mejorar (ej: conexión directa en vez de Pooler) |
| `error` | Configuración faltante o rota que bloquea funcionalidad |
| `skipped` | Check omitido intencionalmente (ej: Gemini no se llama para evitar consumo) |

---

## 6. Recomendaciones que muestra el sistema

| Situación detectada | Recomendación mostrada |
|--------------------|----------------------|
| `DATABASE_URL` no configurada | Configura Transaction Pooler para HITL estable |
| Conexión directa (port 5432) | Usar puerto 6543 y host *.pooler.supabase.com |
| Usuario sin project ref en Pooler | El usuario debe ser postgres.<project-ref> |
| MemorySaver activo | Configurar DATABASE_URL para HITL estable |
| Gemini key ausente | Configurar en Vercel y .env.local |
| MP_ACCESS_TOKEN con prefijo TEST | Reemplazar antes de go-live |
| Ruta crítica faltante | Ejecutar npm run build |
| usage.ts sin helpers | Verificar integridad del archivo |

---

## 7. Acceso y protección

- La página `/app/diagnostico` está dentro del layout autenticado de la app
- La page.tsx hace `createClient().auth.getUser()` + `redirect("/login")` si no hay sesión
- La server action `getSystemHealth()` verifica `!user → throw Unauthorized` como segunda capa
- No hay acceso público — requiere sesión activa

---

## 8. Verificación de rutas

La función `checkCriticalRoutes()` verifica en dos pasos:

1. **Build manifest** (`.next/server/app-paths-manifest.json`) — funciona en dev (post-build) y Vercel
2. **Source files** (fallback) — verifica `src/app/app/*/page.tsx` si el manifest no está disponible

Rutas verificadas: `/app`, `/app/cursos`, `/app/evaluaciones`, `/app/alertas`, `/app/informes`, `/app/evaluar`, `/app/pendientes`, `/app/comunicaciones`, `/app/reforzamiento`, `/app/revision-pedagogica`, `/app/documentos-institucionales`, `/login`, `/reset-password`

---

## 9. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 34 rutas compiladas (33 anteriores + /app/diagnostico) |
| `grep "postgresql://.*@" src/` | ✅ Solo placeholder de texto (`<ref>:<pass>`) en recomendación |
| `grep "console.log.*process.env" src/` | ✅ 0 resultados |

---

## 10. Riesgos pendientes

| Riesgo | Estado |
|--------|--------|
| Gemini no se verifica en tiempo real | Intencional — evita consumo. Recomendación: probar en /app/informes |
| DATABASE_URL solo se valida por formato, no conectividad | Checkpointer mode hint complementa esto |
| Verificación de rutas con `.next/` no disponible en dev sin build previo | Fallback a source files funciona |
| No verifica cuota Gemini restante | No hay endpoint gratuito de Gemini para eso |

---

## 11. Próximo paso recomendado

**PROMPT 8 — Demo mode y onboarding piloto para docentes**

Implementar un modo demo con datos de ejemplo para que docentes puedan explorar PROFEA sin necesidad de crear cursos, alumnos y evaluaciones desde cero. Incluye banner de "Modo Demo", datos sintéticos seguros, y CTA para registrarse.
