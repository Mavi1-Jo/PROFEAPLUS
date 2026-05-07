# PROFEA v0.1.0-pilot — Release Notes

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit final:** `b815b38`  
**Tipo de release:** Piloto controlado — NO producción masiva

---

## Resumen

PROFEA v0.1.0-pilot es la primera versión lista para ser utilizada con docentes reales en entorno controlado. Incluye el flujo completo A→K de trabajo pedagógico asistido por IA, exportación DOCX, demo pública, landing de captación y diagnóstico interno.

Esta versión está diseñada para un piloto pequeño (1–5 docentes) que permita recopilar feedback real antes de escalar.

---

## Qué incluye esta versión

### Módulos disponibles

| Módulo | Ruta | Estado |
|--------|------|--------|
| Inicio / Dashboard | `/app` | ✅ Con onboarding 5 pasos |
| Demo piloto | `/app/demo-piloto` | ✅ Datos ficticios, sin auth |
| Diagnóstico interno | `/app/diagnostico` | ✅ 10 checks de salud |
| Cursos y alumnos | `/app/cursos` | ✅ |
| Evaluaciones grupales | `/app/evaluaciones` | ✅ + Roster automático |
| Evaluación asistida | `/app/evaluar` | ✅ IA opt-in |
| Alertas pedagógicas | `/app/alertas` | ✅ Motor determinístico |
| Pendientes docentes | `/app/pendientes` | ✅ |
| Comunicaciones | `/app/comunicaciones` | ✅ Borrador IA opt-in |
| Resumen semanal | `/app/resumen-semanal` | ✅ Datos reales + narrativa IA |
| Informes pedagógicos | `/app/informes` | ✅ Multiagente + fallback simple |
| Banco de preguntas | `/app/banco-preguntas` | ✅ IA opt-in |
| Recursos pedagógicos | `/app/recursos` | ✅ IA opt-in |
| Reforzamiento | `/app/reforzamiento` | ✅ IA sobre datos reales |
| Revisión pedagógica | `/app/revision-pedagogica` | ✅ Quality check IA |
| Documentos institucionales | `/app/documentos-institucionales` | ✅ IA avanzada + calidad |
| Estilo docente | `/app/estilo` | ✅ Análisis de estilo propio |
| Billing | `/app/billing` | ✅ Mercado Pago (piloto: plan free) |
| Landing pública | `/conoce-profea` | ✅ Con captación piloto |
| Auth (login/signup/reset) | `/login`, `/signup`, etc. | ✅ |

---

## Mejoras técnicas relevantes

- **Informes IA**: LangGraph multiagente + fallback automático a Gemini simple cuando el checkpointer falla. Sin overlay de error.
- **Límites IA**: `consumeUsageOrThrow()` centralizado en todas las acciones IA. Errores 429 mapeados a mensajes en español.
- **AuthRequiredDialog**: Mejorado con link a demo piloto y copy claro.
- **Módulos homologados**: Nombres consistentes en sidebar, páginas y landing.
- **Microcopy IA responsable**: 6 módulos con avisos centralizados desde `PROFEA_COPY`.
- **Exportación DOCX**: Route handlers server-side seguros para informes y documentos institucionales.
- **Health check**: 10 checks internos en `/app/diagnostico`.
- **Empty states**: 5 módulos con estados vacíos mejorados y link al demo.

---

## Seguridad y privacidad

- RLS habilitado y verificado en todas las tablas principales.
- `SUPABASE_SERVICE_ROLE_KEY` solo en server actions, nunca expuesto al cliente.
- `GEMINI_API_KEY` solo en server actions y nodos de grafo.
- `.env.local` no trackeado en Git.
- `supabase/.temp/` no trackeado en Git.
- Sin secretos hardcodeados en `src/`.
- Datos de alumnos protegidos según Ley 21.719 (Chile).
- Pseudonimización de nombres de estudiantes disponible.

---

## IA responsable

- Todos los textos generados son **borradores** que requieren revisión docente.
- La IA **nunca publica automáticamente** ningún contenido.
- PROFEA **no diagnostica estudiantes** ni reemplaza evaluaciones clínicas.
- PROFEA **no reemplaza el criterio pedagógico** del docente.
- Avisos de IA responsable visibles en 6 módulos.
- Demo piloto claramente marcada como datos ficticios.

---

## Límites de uso IA

| Plan | Límite mensual |
|------|----------------|
| Free | 50 acciones IA / mes |
| Pro | 500 acciones IA / mes |
| School | 2000 acciones IA / mes |

Al superar el límite: mensaje claro en español, sin corte silencioso.

---

## Exportación DOCX

- **Informes pedagógicos**: Botón "Descargar DOCX" en historial de informes.
- **Documentos institucionales**: Botón "DOCX" en cada documento expandido.
- Ruta segura: `GET /api/exports/report/[id]` y `GET /api/exports/institutional-document/[id]`.
- Autenticación requerida: 401 si no hay sesión.
- Sin llamadas a IA durante la exportación.
- Librería: `docx` v9.6.1 (pure JS, compatible con Vercel serverless).

---

## Demo piloto

- Ruta: `/app/demo-piloto` (estática, sin auth requerida).
- Datos 100% ficticios: curso "4° Básico B", 4 alumnos de ejemplo.
- Muestra: KPIs, flujo A→K, insights de estudiantes, previews de outputs.
- Aviso visible: datos de ejemplo, no se guardan ni asocian a ninguna cuenta.

---

## Diagnóstico interno

- Ruta: `/app/diagnostico` (auth requerida).
- 10 checks: Supabase, Auth, DB, DATABASE_URL, Checkpointer, Gemini, MP, Rutas, Usage.
- Sin exponer secretos — solo longitud, host redactado, prefijos no sensibles.

---

## Landing pública

- Ruta: `/conoce-profea` (estática, pública).
- SEO optimizado.
- CTA primario hacia `/app/demo-piloto`.
- Captación piloto via `mailto:contacto@profea.cl` (sin backend adicional).
- FAQ de 5 preguntas frecuentes.

---

## Validaciones ejecutadas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ 37 rutas — sin errores |

---

## Limitaciones conocidas

| Limitación | Impacto |
|-----------|---------|
| PDF de informes vía `window.print()` | Depende del navegador, puede fallar con popup blockers |
| Markdown inline (`**bold**`) no se convierte en DOCX | Bajo — texto plano es suficiente para piloto |
| GitHub auto-deploy no configurado | Deploys manuales hasta conectar repo en Vercel |
| Supabase Redirect URLs pendientes de confirmar en prod | Puede afectar reset de contraseña si no se configuró |

---

## No incluido todavía

- Notificaciones por email desde la plataforma.
- Integración directa con Google Classroom o plataformas LMS.
- Dashboard de administrador multi-colegio.
- Versión móvil nativa.
- Reportes analíticos de uso por colegio.
- Billing activo para usuarios piloto (se usa plan free).

---

## Recomendación de uso en piloto

1. Invitar 1–3 docentes al piloto con acceso a `profeaplus.vercel.app`.
2. Usar `/app/demo-piloto` como primer contacto sin auth.
3. Crear cuenta real con `/signup`.
4. Seguir el flujo onboarding en `/app`: Cursos → Alumnos → Evaluación → Informe → Revisión.
5. Recopilar feedback en primera semana.
6. Monitorear `/app/diagnostico` para detectar errores de configuración.
7. Revisar DOCX exportados antes de aprobarlos para uso formal.
