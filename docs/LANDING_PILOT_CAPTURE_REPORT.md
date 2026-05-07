# PROFEA — Reporte PROMPT 10: Landing pública para captación de piloto

**Fecha:** 2026-05-06  
**Rama:** `main`  
**Commit inicial:** `5c51161`

---

## 1. Objetivo

Actualizar la landing `/conoce-profea` para que un docente o directivo chileno entienda qué es PROFEA, lo pruebe en demo, y pueda solicitar participar en el piloto — sin backend adicional, sin formularios complejos.

---

## 2. Archivo modificado

| Archivo | Cambio |
|---------|--------|
| `src/app/conoce-profea/page.tsx` | Reescritura completa con nuevas secciones |

Componentes reutilizados sin modificación:
- `TypewriterDemo` (`src/components/landing/typewriter-demo.tsx`)
- `FeatureShowcase` (`src/components/landing/feature-showcase.tsx`)

---

## 3. Estructura de la página

| Sección | Descripción |
|---------|-------------|
| **Metadata SEO** | `export const metadata: Metadata` con título y descripción optimizados |
| **Navbar** | Logo, "Ver demo" (PlayCircle, sm:flex), "Iniciar sesión", "Crear cuenta gratis" |
| **Hero** | Subtítulo actualizado, CTA primario → `/app/demo-piloto` (indigo), CTA secundario → `/signup`, microcopy sobre datos ficticios, CTA piloto → `mailto:` |
| **TypewriterDemo** | Componente existente, sin cambios |
| **Pain points** | 4 puntos cualitativos (Clock, Users, Sparkles, Shield) sin métricas no verificadas |
| **Flujo conectado A→K** | 7 pasos con ArrowRight separadores, responsive horizontal/vertical |
| **FeatureShowcase** | Componente existente, sin cambios |
| **Módulos** | 12 tarjetas con nombre, descripción corta y conexión al flujo |
| **Para quién es** | 3 perfiles (Docentes, UTP, Colegios) con bullets CheckCircle2 |
| **IA responsable** | Sección dedicada con Shield, 5 puntos, nota Ley 21.719 |
| **Demo piloto highlight** | Grid 2 col: lista de características + CTA card con botón indigo |
| **Captación piloto** | Banner amber con `mailto:` pre-rellenado (asunto + cuerpo) |
| **FAQ** | 5 Q&As estáticas sobre la herramienta |
| **CTA final** | 3 botones: demo piloto (indigo), crear cuenta (white outline), links a login y mailto |
| **Footer** | Links a /privacidad, /terminos, /app/demo-piloto; "docentes" no "profesores" |

---

## 4. CTAs y destinos

| CTA | Destino | Ubicación |
|-----|---------|-----------|
| Ver demo (navbar) | `/app/demo-piloto` | Navbar (sm:flex) |
| Probar la demo gratuita | `/app/demo-piloto` | Hero (primario) |
| Crear cuenta gratis | `/signup` | Hero (secundario) |
| Quiero participar en el piloto | `mailto:contacto@profea.cl?subject=...&body=...` | Hero + sección captación |
| Probar demo ahora | `/app/demo-piloto` | Sección demo highlight |
| Demo piloto | `/app/demo-piloto` | CTA final + footer |
| Solicitar piloto → | `mailto:contacto@profea.cl?subject=...` | CTA final |

---

## 5. Módulos documentados (12 tarjetas)

| Módulo | Icono | Conecta |
|--------|-------|---------|
| Cursos y alumnos | Users | Evaluaciones, alertas |
| Evaluaciones grupales | ClipboardList | Roster, alertas |
| Motor de alertas | Bell | Pendientes, comunicaciones |
| Evaluación asistida | CheckSquare | Gradebook, informes |
| Informes pedagógicos | FileText | Documentos, calidad |
| Comunicaciones | MessageSquare | Apoderados desde alertas |
| Banco de preguntas | BookOpenCheck | Reforzamiento, evaluaciones |
| Recursos pedagógicos | Library | Banco, reforzamiento |
| Reforzamiento | Target | Alertas, banco, recursos |
| Revisión pedagógica | ShieldCheck | Documentos, banco, recursos |
| Resumen semanal | BarChart3 | Alertas, pendientes |
| Documentos institucionales | Building2 | Calidad, evaluaciones |

---

## 6. IA responsable en la landing

| Elemento | Contenido |
|----------|-----------|
| Sección dedicada | Shield icon + título + 5 bullets |
| Bullet 1 | Resultados son borradores, nunca publicados automáticamente |
| Bullet 2 | Docente revisa y aprueba cada documento |
| Bullet 3 | PROFEA no diagnostica estudiantes ni reemplaza evaluaciones clínicas |
| Bullet 4 | No reemplaza el criterio pedagógico ni las decisiones del profesor |
| Bullet 5 | Ayuda a ordenar información y acelerar tareas repetitivas |
| Nota legal | Datos de estudiantes protegidos según Ley 21.719 |

---

## 7. FAQ (5 preguntas)

| Pregunta | Respuesta clave |
|----------|----------------|
| ¿PROFEA reemplaza al profesor? | No. Genera borradores, el docente aprueba. |
| ¿Los documentos quedan listos automáticamente? | No. Todos son borradores editables. |
| ¿Qué datos de mis alumnos procesa? | Solo lo que el docente ingresa. Nombre y curso. Sin datos sensibles sin consentimiento. |
| ¿Funciona en Chile? | Sí. Adaptado a currículo MINEDUC, comunicaciones formales chilenas y Ley 21.719. |
| ¿Cuánto cuesta el piloto? | El piloto es gratuito por tiempo limitado. |

---

## 8. Decisiones de diseño

| Decisión | Razón |
|----------|-------|
| Sin métricas numéricas ("8 horas al mes") | No hay datos reales que respalden cifras exactas; se reemplazaron por afirmaciones cualitativas |
| Sin testimonios reales | Piloto aún no lanzado; se evitaron testimonios ficticios |
| `mailto:` en lugar de formulario | Sin backend adicional; el piloto es pequeño y contacto directo es suficiente |
| CTA primario → `/app/demo-piloto` | Reducir fricción: probar antes de registrarse |
| Sección "Para quién es" con 3 perfiles | Docentes, UTP y colegios son los 3 grupos objetivo del piloto |
| Ley 21.719 mencionada explícitamente | Confianza institucional en contexto chileno |

---

## 9. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores ni warnings |
| `npx tsc --noEmit` | ✅ Sin errores de tipos |
| `npm run build` | ✅ `/conoce-profea` compila como `○` (estático) |

---

## 10. Seguridad y ética

| Ítem | Estado |
|------|--------|
| Secretos hardcodeados en página | ✅ Ninguno |
| Métricas no verificables | ✅ Eliminadas — solo afirmaciones cualitativas |
| Testimonios falsos | ✅ Ninguno — sección omitida hasta piloto real |
| "PROFEA reemplaza al profesor" (afirmativo) | ✅ Ausente — solo en FAQ como negación |
| "diagnostica estudiantes" (afirmativo) | ✅ Ausente — solo en sección IA como negación |
| `mailto:` con datos pre-rellenados | ✅ Abre cliente de correo local, no envía datos a servidor |

---

## 11. Riesgos pendientes

| Riesgo | Mitigación |
|--------|-----------|
| `mailto:contacto@profea.cl` redirige a cuenta no configurada | Verificar que la cuenta exista antes del lanzamiento del piloto |
| Sección "Para quién es" puede necesitar ajuste post-piloto | Copy genérico que admite edición sin cambio de estructura |
| FAQ sin respuesta sobre privacidad detallada | Link a `/privacidad` disponible en footer |

---

## 12. Próximo paso recomendado

**PROMPT 11 — Primera ronda de feedback con docentes piloto**

Después del lanzamiento del piloto: recopilar feedback, iterar sobre pain points reales, y validar si el flujo A→K es comprensible para docentes sin onboarding guiado.
