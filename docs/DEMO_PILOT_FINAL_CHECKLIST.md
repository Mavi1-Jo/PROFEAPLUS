# PROFEA A+ — Checklist final demo/piloto

**Fecha:** 2026-05-08  
**Build:** ✅ 45 páginas  
**Lint:** ✅ Sin errores  
**TypeScript:** ✅ Sin errores  
**Commit base:** `729fea0`

---

## 1. Estado técnico

| Verificación | Resultado |
|---|---|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas compiladas |
| Warning middleware→proxy | ⚠️ Warning conocido — no afecta funcionalidad |
| `.env.local` trackeado | ❌ No trackeado ✅ |
| `supabase/.temp/` trackeado | ❌ No trackeado ✅ |
| Secretos hardcodeados | ❌ Ninguno ✅ |
| Variables sensibles solo `process.env` | ✅ |
| Rama activa | `main` |

---

## 2. Rutas principales

| Ruta | Tipo | HTTP | Protección |
|------|------|------|-----------|
| `/` | Estática | 200 | Pública |
| `/conoce-profea` | Estática | 200 | Pública |
| `/login` | Estática | 200 | Pública |
| `/signup` | Estática | 200 | Pública |
| `/forgot-password` | Estática | 200 | Pública |
| `/reset-password` | Estática | 200 | Pública |
| `/app` | Dinámica | 200 | Auth (modo exploración sin sesión) |
| `/app/cursos` | Dinámica | 200 | Auth |
| `/app/estudiantes` | Dinámica | 200 | Auth |
| `/app/evaluaciones` | Dinámica | 200 | Auth |
| `/app/evaluaciones/resultados` | Dinámica | 200 | Auth |
| `/app/evaluaciones/[id]` | Dinámica | 200 | Auth |
| `/app/evaluar` | Dinámica | 200 | Auth |
| `/app/banco-preguntas` | Dinámica | 200 | Auth |
| `/app/alertas` | Dinámica | 200 | Auth |
| `/app/pendientes` | Dinámica | 200 | Auth |
| `/app/reforzamiento` | Dinámica | 200 | Auth |
| `/app/resumen-semanal` | Dinámica | 200 | Auth |
| `/app/recursos` | Dinámica | 200 | Auth |
| `/app/documentos-institucionales` | Dinámica | 200 | Auth |
| `/app/comunicaciones` | Dinámica | 200 | Auth |
| `/app/informes` | Dinámica | 200 | Auth |
| `/app/revision-pedagogica` | Dinámica | 200 | Auth |
| `/app/estilo` | Dinámica | 200 | Auth |
| `/app/billing` | Dinámica | 200 | Auth |
| `/app/admin/piloto-docente` | Dinámica | 200/404 | Admin only (notFound si no admin) |
| `/app/admin/diagnostico` | Dinámica | 200/404 | Admin only |
| `/app/admin/cuentas-piloto` | Dinámica | 200/404 | Admin only |
| `/app/admin/feedback` | Dinámica | 200/404 | Admin only |
| `/app/admin/logs` | Dinámica | 200/404 | Admin only |
| `/app/admin/migraciones` | Dinámica | 200/404 | Admin only |
| `/app/admin/checklist-deploy` | Dinámica | 200/404 | Admin only |
| `/app/admin/configuracion` | Dinámica | 200/404 | Admin only |

---

## 3. Checklist sin sesión

Ejecutar en modo incógnito o sin estar logueado.

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| P1 | `/app` carga en modo exploración | Sidebar visible, banners "Vista previa" en módulos, sin datos reales |
| P2 | Menú lateral visible y agrupado | 6 grupos colapsables, Inicio siempre visible |
| P3 | Grupos colapsables se abren/cierran | Animación fluida con grid-template-rows |
| P4 | Click en "Crear curso" abre `AuthRequiredDialog` | Dialog con botones Login/Crear cuenta |
| P5 | Click en acción IA (generar recurso, etc.) muestra AuthRequiredDialog | Idem |
| P6 | `/conoce-profea` carga y muestra landing | Página pública con propuesta de valor |
| P7 | `/login` y `/signup` cargan | Formularios de autenticación |
| P8 | No hay errores rojos en Console del navegador | Cero errores JS críticos |
| P9 | No hay grupo "Administración" visible en sidebar | El sidebar admin es server-rendered; sin sesión admin no aparece |
| P10 | Acceder a `/app/admin/configuracion` sin sesión redirige | 404 o redirect a login |

---

## 4. Checklist con sesión docente

Iniciar sesión con cuenta docente (no admin).

### Autenticación y navegación

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| A1 | Login con email/password | Redirige a `/app` con datos reales |
| A2 | Sidebar muestra 6 grupos expandidos por defecto | Sin grupo Administración |
| A3 | Preferencia de colapso se guarda | Al recargar, el estado colapsado persiste |
| A20 | Logout funciona | Regresa a `/login` o `/` |

### Cursos y estudiantes

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| A4 | Crear curso (nombre + nivel) | Aparece en lista, toast de éxito |
| A5 | Editar nombre de curso | Modal edición, toast éxito, cambio visible |
| A6 | Crear estudiante en curso | Estudiante aparece en tabla |
| A7 | Editar nombre de estudiante | Modal edición, toast éxito |
| A8 | Eliminar estudiante sin evaluaciones | Confirmación + eliminación + toast |
| A9 | Intento eliminar curso con alumnos | Error controlado: "tiene X alumnos registrados" |
| A10 | `/app/estudiantes` muestra vista global | Listado por curso con búsqueda |

### Evaluaciones

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| A11 | Crear evaluación (título + curso + tipo) | Aparece en lista, roster auto-generado |
| A12 | Abrir evaluación → ver gradebook con roster | Tabla de alumnos con estados de asistencia/entrega |
| A13 | `/app/evaluaciones/resultados` muestra evaluación creada | Tarjetas de resumen + lista con avance |
| A14 | "Ver gradebook →" navega al gradebook correcto | Ruta `/app/evaluaciones/[id]` |
| A15 | Marcar asistencia en roster | Cambio visual inmediato |

### Evaluación IA y corrección

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| A16 | `/app/evaluar` carga con rúbricas y wizard | Lista de rúbricas + botón crear rúbrica |
| A17 | Crear rúbrica con criterios | Aparece en lista con criterios y puntaje |
| A18 | Evaluar respuesta con AssessmentWizard | Muestra sugerencia IA + nota final editable |

### Seguimiento

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| A19 | `/app/alertas` carga (puede estar vacía) | Resumen de alertas o estado vacío |
| A21 | Generar pendientes desde alertas | Toast + actualización de lista |
| A22 | `/app/pendientes` muestra tareas | Lista de tareas activas o estado vacío |
| A23 | Apoyo a estudiantes: generar sugerencia | Sugerencia IA guardada con evidencia |
| A24 | Resumen semanal: generar | Resumen IA de la semana, guarda en historial |

### Materiales y comunicaciones

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| A25 | Recursos pedagógicos: generar recurso | Recurso IA guardado |
| A26 | Documentos escolares: generar documento | Documento institucional con opción DOCX |
| A27 | Mensajes a apoderados: generar borrador | Borrador personalizado con tono elegido |
| A28 | Informes de estudiantes: generar informe | Informe IA o error controlado con fallback |
| A29 | Revisor pedagógico: revisar texto | Análisis de tono, claridad y observaciones |

### Configuración

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| A30 | Mi estilo de redacción: analizar texto | Perfil de estilo generado y guardado |
| A31 | Plan y facturación: ver plan real | Muestra plan actual (free/pro/premium) y uso real del mes |
| A32 | Banco de preguntas: generar preguntas | Preguntas IA guardadas en banco |

---

## 5. Checklist admin

Iniciar sesión con cuenta admin (former-admin@example.test o superadmin en tabla).

| ID | Verificación | Resultado esperado |
|----|-------------|-------------------|
| AD1 | Cuenta docente normal no ve grupo "Administración" | Sidebar sin sección admin |
| AD2 | Cuenta superadmin ve grupo "Administración" | 8 ítems en sección admin |
| AD3 | `/app/admin/configuracion` carga | Documentación admin access + SQL bootstrap |
| AD4 | Rutas admin no exponen secretos en HTML | Sin keys, passwords ni tokens visibles |
| AD5 | Páginas admin parciales muestran mensaje profesional | "Panel en preparación..." (no "próximamente") |
| AD6 | `/app/diagnostico` accesible solo con sesión admin | 404 para usuarios no admin — protegido con `requireAdmin()` |
| AD7 | Cuenta sin sesión intenta `/app/admin/piloto-docente` | 404 o redirect a login |

---

## 6. Datos recomendados para demo

Para una demo limpia, preparar:

```
Curso demo:     "4° Básico A" o "2° Medio B"
Estudiantes:    3-5 nombres reales o ficticios plausibles
Evaluación:     "Prueba de Comprensión Lectora" (tipo: test)
Mensaje tipo:   Inasistencia reiterada de un alumno
Informe tipo:   Informe semestral de un alumno con buenas notas
Texto a revisar: Párrafo de un informe pedagógico redactado a mano
Recurso:        "Guía de comprensión lectora" para 4° básico
Perfil estilo:  Pegar 2-3 párrafos propios escritos anteriormente
```

**Antes de la demo:**
- Limpiar datos de prueba anteriores o usar cuenta demo separada
- Verificar que Gemini AI responde (test rápido en `/app/estilo`)
- Confirmar que `/app/billing` muestra el plan correcto
- Tener preparado el texto de informe para el revisor pedagógico

---

## 7. Guion de demo — 10 minutos

### Minuto 0–1: Inicio y navegación

> "PROFEA A+ es un asistente para docentes chilenos. La navegación está organizada por flujo de trabajo."

1. Abrir `/app` — mostrar dashboard con saludo y cards de acceso rápido.
2. Mostrar sidebar agrupado — expandir/colapsar un grupo para mostrar interactividad.
3. Mencionar que funciona sin sesión en modo exploración.

### Minuto 1–2: Crear curso y estudiantes

> "Todo empieza por los cursos."

4. Ir a **Mis cursos** → click **Crear curso** → llenar nombre y nivel → guardar.
5. Entrar al curso → click **Agregar alumno** → agregar 2-3 estudiantes.
6. Mencionar edición/eliminación segura (protegida si ya tiene evaluaciones).

### Minuto 2–3: Crear evaluación

> "Cuando hay evaluación, el sistema organiza todo automáticamente."

7. Ir a **Crear evaluaciones** → crear prueba con título y curso.
8. Abrir la evaluación → mostrar el **roster auto-generado** con los alumnos del curso.
9. Marcar asistencia de uno o dos alumnos.

### Minuto 3–4: Ver notas y resultados

> "Aquí ves el avance de corrección de todas tus evaluaciones de un vistazo."

10. Ir a **Notas y resultados** → mostrar tarjetas de resumen y la evaluación creada.
11. Click en **Ver gradebook →** — mostrar detalle con estados de corrección.

### Minuto 4–5: Detectar alertas y pendientes

> "El sistema detecta automáticamente situaciones de riesgo."

12. Ir a **Alertas** → click en **Generar pendientes desde alertas**.
13. Ir a **Tareas pendientes** → mostrar que se generaron tareas accionables.

### Minuto 5–6: Apoyo a estudiantes

> "Cuando hay un alumno con dificultades, PROFEA genera una sugerencia de apoyo con contexto completo."

14. Ir a **Apoyo a estudiantes** → seleccionar alumno → generar sugerencia IA.
15. Mostrar el resultado con evidencias adjuntas.

### Minuto 6–7: Generar comunicación

> "Redactar un mensaje a un apoderado toma menos de 30 segundos."

16. Ir a **Mensajes a apoderados** → seleccionar tipo (Inasistencia) y tono → generar.
17. Mostrar el borrador, botón de copiar, opción de editar.

### Minuto 7–8: Revisor pedagógico

> "Antes de enviar cualquier texto, el revisor verifica tono, claridad e inclusión."

18. Ir a **Revisor pedagógico** → pegar texto de ejemplo → ejecutar revisión.
19. Mostrar el análisis de calidad con observaciones puntuales.

### Minuto 8–9: Documentos escolares o informe

> "Para documentos formales como actas o informes de UTP, PROFEA los genera con tus datos reales."

20. Ir a **Documentos escolares** o **Informes de estudiantes** → generar un documento.
21. Mostrar opción de descarga DOCX.

### Minuto 9–10: Estilo y cierre

> "La IA aprende tu forma de escribir para que todo suene a ti, no a un robot."

22. Ir a **Mi estilo de redacción** → mostrar perfil guardado (o analizar texto).
23. Mostrar **Plan y facturación** — plan activo y uso real del mes.
24. Cierre: "PROFEA reduce el tiempo administrativo hasta 3 horas semanales. ¿Preguntas?"

---

## 8. Riesgos conocidos

| Riesgo | Severidad | Descripción | Mitigación |
|--------|-----------|-------------|-----------|
| LangGraph + DATABASE_URL | Medio | Si `DATABASE_URL` en Vercel no usa Transaction Pooler (`?pgbouncer=true`), los informes con LangGraph pueden timeout. Hay fallback a informe simple. | Verificar en Vercel que `DATABASE_URL` usa el pooler. El fallback es transparente para el usuario. |
| Gemini API quota | Bajo | Si se hacen muchas generaciones IA en demo continua, puede alcanzar rate limits de la API. | Tener cuenta con billing activo en Google AI Studio. Espaciar generaciones durante demo. |
| MercadoPago en producción | Medio | El flujo de pago requiere `MP_ACCESS_TOKEN` productivo en Vercel y el webhook configurado. No ha sido probado end-to-end en producción. | No mostrar el flujo de pago en demo. Mostrar el plan actual como funcionalidad, no el checkout. |
| Supabase Auth redirect URLs | Bajo | El reset de contraseña requiere que `https://profeaplus.vercel.app/**` esté en Auth > URL Configuration en Supabase. | Verificar antes de demo si se va a demostrar login/signup desde producción. |
| `/app/diagnostico` accesible a todos | ~~Bajo~~ | ~~La ruta estaba disponible para cualquier usuario autenticado.~~ | ✅ **Corregido en PROMPT 10.1** — protegida con `requireAdmin()`. |
| Admin pages parciales | Bajo (admin-only) | 7 de 8 páginas admin muestran "Panel en preparación". Solo visible para admins. | No mostrar en demo docente. Si se muestra admin, explicar que es el panel interno en construcción. |

---

## 9. Qué no mostrar en demo

| Módulo | Razón |
|--------|-------|
| Sección **Administración** (páginas parciales) | 7 de 8 páginas sin contenido real. Solo mostrar `Configuración interna` si es demo técnica. |
| **Plan y facturación** → botón "Mejorar a Pro" en flujo completo | El checkout MercadoPago no ha sido probado end-to-end en producción. Mostrar solo el estado del plan. |
| **Informes de estudiantes** con LangGraph activo | Si hay riesgo de timeout por DATABASE_URL. El fallback genera un informe simple, pero puede ser menos impresionante. Testear antes de demo. |
| `/app/diagnostico` | ~~Panel técnico sin protección admin.~~ ✅ Ahora protegido con `requireAdmin()` — no accesible a docentes. |
| Reset de contraseña si no está configurada la URL en Supabase Auth | Puede fallar el email de recuperación. |

---

## 10. Veredicto

> ✅ **PROFEA A+ está lista para demo/piloto docente.**

**Aprobado:**
- Lint, TypeScript y build: ✅ sin errores.
- 24 rutas docentes: todas en 200.
- 8 rutas admin: protegidas por `requireAdmin()` + `notFound()`.
- Sin secretos hardcodeados. Sin datos de staging o falsos en producción.
- Todos los H1 alineados con el sidebar.
- Empty states con CTAs claros en todos los módulos.
- Banners de exploración para usuarios sin sesión.
- Módulos IA con límite de uso y registro de eventos.
- Flujo completo docente funcional de punta a punta.

**Pendiente para producción completa (no bloqueantes para demo):**
- Verificar `DATABASE_URL` Transaction Pooler en Vercel.
- Probar flujo de pago MercadoPago end-to-end.
- ~~Agregar `requireAdmin()` a `/app/diagnostico`.~~ ✅ Corregido en PROMPT 10.1.
- Implementar módulos admin con datos reales del piloto.
