# PROFEA — Backlog v0.2.0 template

**Versión base:** v0.1.0-pilot  
**Versión objetivo:** v0.2.0  
**Fecha de creación:** 2026-05-07  
**Estado:** Plantilla — completar con hallazgos reales post-piloto

---

## 1. Objetivo de v0.2.0

v0.2.0 resuelve los problemas de adopción detectados en el piloto controlado v0.1.0.

No agrega módulos nuevos sin evidencia. No expande alcance. Consolida lo que existe para que más docentes puedan adoptarlo con menos fricción.

**Criterio central:**
> v0.2.0 está completo cuando los hallazgos P0 y P1 del piloto están resueltos, y el índice de comprensión promedio del formulario de feedback supera 4.0/5.0 en al menos 3 docentes nuevos.

---

## 2. Criterios de entrada al backlog v0.2.0

Para que un ítem entre al backlog de v0.2.0 debe cumplir:

- Tiene evidencia real de al menos 1 sesión piloto (formulario u observación).
- Su `priority_score` en el tablero es ≥ 3.40 (P0 o P1).
- No requiere nueva migración de base de datos ni nuevo servicio externo.
- No contradice el principio de IA responsable (borradores revisables, sin diagnóstico).
- Puede validarse con lint + tsc + build en menos de 30 minutos.

---

## 3. Criterios de salida (Definition of Done)

Un ítem de v0.2.0 está "Done" cuando:

- [ ] El cambio está implementado en `main`.
- [ ] `npm run lint` pasa sin errores.
- [ ] `npx tsc --noEmit` pasa sin errores.
- [ ] `npm run build` pasa sin errores.
- [ ] El comportamiento esperado fue verificado manualmente en producción o en demo.
- [ ] No se introdujeron regresiones en módulos adyacentes.
- [ ] La documentación afectada fue actualizada.

---

## 4. Épicas sugeridas

| Código | Épica | Descripción |
|--------|-------|-------------|
| `E1` | UX onboarding | Mejorar el primer uso: dónde empezar, qué hacer, qué esperar |
| `E2` | Confianza y privacidad | Reforzar mensajes sobre datos, IA responsable y control docente |
| `E3` | Calidad IA | Mejorar relevancia y contexto de borradores generados |
| `E4` | Informes y documentos | Reducir fricción en generación, edición y descarga |
| `E5` | Flujo evaluaciones-alertas | Conectar mejor evaluaciones → alertas → pendientes |
| `E6` | Performance y estabilidad | Reducir tiempos de carga, manejar errores más limpiamente |
| `E7` | Piloto colegio/UTP | Funcionalidades para facilitar adopción institucional |
| `E8` | Soporte y capacitación | Tutoriales, tooltips, guías dentro del sistema |

---

## 5. Template de ticket

```markdown
## Ticket: [título breve]

- **ID:** T-XXX
- **Prioridad:** P0 / P1 / P2
- **Épica:** E1 / E2 / ... (ver tabla de épicas)
- **Fuente:** ID del hallazgo en tablero de priorización (H-XXX)
- **Problema:** Descripción clara del problema detectado en el piloto.
- **Evidencia:** Cita literal del docente o descripción de la observación.
- **Usuario afectado:** Docente individual / UTP / Director
- **Impacto:** Qué ocurre si no se resuelve.
- **Solución propuesta:** Qué cambiar concretamente.
- **Criterios de aceptación:**
  - [ ] Criterio 1
  - [ ] Criterio 2
- **Riesgos:** Posibles efectos secundarios.
- **Archivos probables:** src/... o docs/...
- **Validaciones:** lint / tsc / build / manual
- **Estado:** Pendiente / En progreso / Resuelto
```

---

## 6. Backlog P0 — Corregir antes de ampliar piloto

> Completar con hallazgos P0 reales del tablero de priorización.

| ID | Ticket | Épica | Fuente | Esfuerzo | Estado |
|----|--------|-------|--------|----------|--------|
| T-001 | *(completar con hallazgo real P0)* | | | | Pendiente |
| T-002 | *(completar con hallazgo real P0)* | | | | Pendiente |

**Nota:** Si no hay hallazgos P0 después del piloto, registrar explícitamente: "Sin P0 detectados — piloto puede ampliarse."

---

## 7. Backlog P1 — Corregir en v0.2.0

> Completar con hallazgos P1 reales del tablero de priorización.

| ID | Ticket | Épica | Fuente | Esfuerzo | Estado |
|----|--------|-------|--------|----------|--------|
| T-010 | *(completar con hallazgo real P1)* | | | | Pendiente |
| T-011 | *(completar con hallazgo real P1)* | | | | Pendiente |
| T-012 | *(completar con hallazgo real P1)* | | | | Pendiente |
| T-013 | *(completar con hallazgo real P1)* | | | | Pendiente |
| T-014 | *(completar con hallazgo real P1)* | | | | Pendiente |

---

## 8. Backlog P2 — Planificar para v0.2.x

> Completar con hallazgos P2 reales del tablero de priorización.

| ID | Ticket | Épica | Fuente | Esfuerzo | Estado |
|----|--------|-------|--------|----------|--------|
| T-020 | *(completar con hallazgo real P2)* | | | | Pendiente |
| T-021 | *(completar con hallazgo real P2)* | | | | Pendiente |

---

## 9. No hacer todavía — Lista de exclusiones

Los siguientes ítems están explícitamente fuera del alcance hasta tener más evidencia:

| Ítem | Razón |
|------|-------|
| Integración con libro de clases (Sige, etc.) | Requiere acceso a APIs externas; sin evidencia suficiente |
| Aplicación móvil nativa | Alto costo de desarrollo; web responsive es suficiente para piloto |
| Multi-colegio avanzado (portal institucional) | Sin modelo de negocio validado; piloto es 1–5 docentes individuales |
| Analítica institucional pesada (dashboards de director) | Sin datos reales suficientes; prematuro |
| Publicación automática de documentos | Contradice principio de IA responsable — revisión docente siempre requerida |
| Diagnósticos clínicos o psicológicos de estudiantes | Fuera de alcance por principio; requeriría profesionales certificados |
| Nuevos módulos IA antes de estabilizar uso real | Agregar antes de validar los existentes aumenta complejidad sin evidencia |
| Internacionalización (idiomas distintos al español) | Sin evidencia de necesidad; Chile es el mercado objetivo |
| Integración con Mercado Pago por curso/módulo | El modelo de precios no está validado con docentes aún |

---

## 10. Checklist de cierre v0.2.0

Antes de lanzar v0.2.0, verificar:

- [ ] Todos los tickets P0 están en estado "Resuelto".
- [ ] Todos los tickets P1 están en estado "Resuelto" o justificadamente pospuestos.
- [ ] Lint ✅ | TypeScript ✅ | Build ✅
- [ ] Se verificó manualmente en producción con al menos 1 docente nuevo.
- [ ] El índice de comprensión promedio en nuevas sesiones es ≥ 4.0/5.0.
- [ ] El formulario de feedback fue actualizado si cambió la UX.
- [ ] La documentación pública (README, CURRENT_PROJECT_STATUS) refleja v0.2.0.
- [ ] Los release notes v0.2.0 fueron redactados.
- [ ] El tablero de priorización fue actualizado con los hallazgos resueltos.
- [ ] No se introdujeron nuevas dependencias sin justificación.
