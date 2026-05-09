# PROFEA A+ — PROMPT 11.1 Alineación UX/H1

**Fecha:** 2026-05-09

---

## 1. Objetivo

Alinear todos los H1 visibles de las rutas docentes con la estructura oficial final de PROFEA A+, corrigiendo los nombres que el QA exhaustivo detectó como desalineados respecto al menú lateral.

---

## 2. Auditoría previa

| Ruta | H1 antes | H1 esperado | Requiere cambio |
|------|----------|-------------|----------------|
| `/app` | (saludo dinámico) | Inicio | No — es correcto |
| `/app/cursos` | "Mis cursos" | "Mis cursos" | No |
| `/app/estudiantes` | "Estudiantes" | "Estudiantes" | No |
| `/app/evaluaciones` | "Crear evaluaciones" | "Crear evaluaciones" | No |
| `/app/evaluar` | "Corregir con IA" | "Corregir con IA" | No |
| `/app/evaluaciones/resultados` | "Notas y resultados" | "Notas y resultados" | No |
| `/app/banco-preguntas` | "Banco de preguntas" | "Banco de preguntas" | No |
| `/app/alertas` | "Alertas" | "Alertas" | No |
| `/app/pendientes` | "Tareas pendientes" | "Tareas pendientes" | No |
| `/app/reforzamiento` | "Apoyo a estudiantes" | "Apoyo a estudiantes" | No |
| `/app/resumen-semanal` | "Resumen semanal" | "Resumen semanal" | No |
| `/app/recursos` | "Recursos pedagógicos" | "Recursos pedagógicos" | No |
| `/app/documentos-institucionales` | "Documentos institucionales" | "Documentos escolares" | **SÍ** |
| `/app/comunicaciones` | "Comunicaciones" | "Mensajes a apoderados" | **SÍ** |
| `/app/informes` | "Informes" | "Informes de estudiantes" | **SÍ** |
| `/app/revision-pedagogica` | "Revisor pedagógico" | "Revisor pedagógico" | No |
| `/app/estilo` | "Mi estilo de redacción" | "Mi estilo de redacción" | No |
| `/app/billing` | "Suscripción y Uso" | "Plan y facturación" | **SÍ** |

**4 páginas con H1 desalineado. 14 páginas ya correctas.**

---

## 3. H1 corregidos

| Ruta | Antes | Después |
|------|-------|---------|
| `/app/billing` | "Suscripción y Uso" (sin ícono, sin subtítulo) | "Plan y facturación" con `CreditCard w-8` y subtítulo |
| `/app/documentos-institucionales` | "Documentos institucionales" | "Documentos escolares" |
| `/app/comunicaciones` | "Comunicaciones" | "Mensajes a apoderados" |
| `/app/informes` | "Informes" (sin ícono) | "Informes de estudiantes" con `FileText w-8` |

---

## 4. Subtítulos corregidos

| Ruta | Subtítulo anterior | Subtítulo nuevo |
|------|-------------------|----------------|
| `/app/billing` | (sin subtítulo) | "Revisa tu plan, uso mensual y opciones para ampliar las funciones de Profe A+." |
| `/app/documentos-institucionales` | "Genera y gestiona informes formales, actas y planes de apoyo con el respaldo de IA y tus datos reales." | "Crea y gestiona documentos escolares para reuniones, UTP, coordinación interna y seguimiento pedagógico." |
| `/app/comunicaciones` | "Redacta mensajes humanizados a apoderados con el tono adecuado. Copia y pega en WhatsApp o correo." | "Redacta mensajes claros y profesionales para apoderados, usando borradores editables antes de enviarlos." |
| `/app/informes` | "Crea informes pedagógicos con tu propio estilo. La IA genera un borrador y tú lo revisas y ajustas." | "Genera informes de estudiantes con apoyo de IA, siempre revisables y aprobados por el docente." |

También se actualizó el `<metadata>` de `documentos-institucionales`:
- `title`: "Documentos Institucionales | PROFEA" → "Documentos escolares | PROFEA"
- `description`: actualizada para coincidir con el nuevo subtítulo

---

## 5. Estados vacíos corregidos

| Componente | Antes | Después |
|-----------|-------|---------|
| `InstitutionalDocumentList` (empty state) | "Aún no hay documentos institucionales" | "Aún no tienes documentos escolares" |
| Texto secundario | "Genera tu primer documento con IA (informe UTP, acta, plan de apoyo) usando el botón de arriba." | "Genera o guarda documentos para reuniones, coordinación pedagógica o seguimiento interno." |

---

## 6. Navegación validada

El sidebar `src/components/app-sidebar.tsx` ya tenía los nombres correctos. Sin cambios requeridos.

| Ítem sidebar | Nombre | Href | Estado |
|-------------|--------|------|--------|
| Documentos escolares | "Documentos escolares" | `/app/documentos-institucionales` | ✅ Ya correcto |
| Mensajes a apoderados | "Mensajes a apoderados" | `/app/comunicaciones` | ✅ Ya correcto |
| Informes de estudiantes | "Informes de estudiantes" | `/app/informes` | ✅ Ya correcto |
| Plan y facturación | "Plan y facturación" | `/app/billing` | ✅ Ya correcto |

---

## 7. Validaciones técnicas

| Comando | Resultado |
|---------|-----------|
| `npm run lint` | ✅ Sin errores |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ 45 páginas |

---

## 8. Seguridad

| Check | Resultado |
|-------|-----------|
| `.env.local` trackeado | ❌ No ✅ |
| `supabase/.temp/` trackeado | ❌ No ✅ |
| Secrets hardcodeados | ❌ Ninguno ✅ |
| Migraciones nuevas | ❌ No requeridas ✅ |
| Cambios de lógica | ❌ Solo texto visible ✅ |
| Push | ❌ No realizado ✅ |

---

## 9. Commit

Ver hash en `git log --oneline`.

---

## 10. Próximo paso recomendado

**PROMPT 11.2** — Bloquear exportación de documentos escolares hasta aprobación docente, o continuar con otros hallazgos del QA exhaustivo.
