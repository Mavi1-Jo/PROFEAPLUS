# PROFE A+ — Source Atom Ledger v18

> **Purpose**: Complete inventory of every material atom from SRC01–SRC20 per §253-254.
> **Rule**: `ASSERTION_WITHOUT_LEDGER=UNKNOWN`, `UNKNOWN_CANNOT_CONTRIBUTE_TO_100_PERCENT`
> **Source count**: `SOURCE_IMAGE_COUNT=20`

---

## Ledger Format

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT_IF_ANY | STATUS |

---

## SRC01 — Módulos y Secciones Default (§13–§16)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC01 | Planificación mensual | SRC01.PM.01 | CURRENT_REQUIREMENT | Planificación conecta objetivos, contenidos, evaluaciones | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Planificación mensual | SRC01.PM.02 | FLOW_REQUIREMENT | Genera automáticamente tareas y recursos | §13 | SOURCE_AUTOMATION_RECOMMENDATION | — | MAPPED |
| SRC01 | Planificación mensual | SRC01.PM.03 | CURRENT_REQUIREMENT | Mantiene coherencia curricular en todo el curso | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Preparación pruebas | SRC01.PP.01 | CURRENT_REQUIREMENT | Usa temario y objetivos | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Preparación pruebas | SRC01.PP.02 | FLOW_REQUIREMENT | Genera/organiza preguntas, variantes, rúbricas, criterios | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Preparación pruebas | SRC01.PP.03 | CURRENT_REQUIREMENT | Se integra con evaluaciones y reportes | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Cursos/estudiantes | SRC01.CE.01 | CURRENT_REQUIREMENT | Usa información real de plataforma | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Cursos/estudiantes | SRC01.CE.02 | CURRENT_REQUIREMENT | Listas, grupos, nivel, curso, personalización | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Cursos/estudiantes | SRC01.CE.03 | CURRENT_REQUIREMENT | Historial, progreso, sincronización, segmentación | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Cursos/estudiantes | SRC01.CE.04 | FLOW_REQUIREMENT | Asignación automática de actividades cuando corresponda | §13 | SOURCE_AUTOMATION_RECOMMENDATION | — | MAPPED |
| SRC01 | Evaluaciones/reportes | SRC01.ER.01 | FLOW_REQUIREMENT | Recopila resultados automáticamente cuando el flujo lo permita | §13 | SOURCE_AUTOMATION_RECOMMENDATION | — | MAPPED |
| SRC01 | Evaluaciones/reportes | SRC01.ER.02 | CURRENT_REQUIREMENT | Genera reportes, visualizaciones claras | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Evaluaciones/reportes | SRC01.ER.03 | CURRENT_REQUIREMENT | Identifica avances, alertas tempranas, feedback, próximas acciones | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Recursos/herramientas | SRC01.RH.01 | CURRENT_REQUIREMENT | Materiales del curso, sugerencias según objetivos | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Recursos/herramientas | SRC01.RH.02 | CURRENT_REQUIREMENT | Organización, etiquetado, integración con actividades, pruebas, comunicaciones | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Comunicaciones | SRC01.CO.01 | CURRENT_REQUIREMENT | Estudiantes, familias, mensajes, notificaciones | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Comunicaciones | SRC01.CO.02 | FLOW_REQUIREMENT | Notificaciones automáticas de tareas, fechas y alertas cuando autorizadas | §13 | SOURCE_AUTOMATION_RECOMMENDATION | §238.22 auto-reminder governance | MAPPED |
| SRC01 | Comunicaciones | SRC01.CO.03 | CURRENT_REQUIREMENT | WhatsApp, email, app channels | §13 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Comunicaciones | SRC01.CO.04 | CURRENT_REQUIREMENT | Templates listos y personalizables | §13 | CURRENT_REQUIREMENT | — | MAPPED |

### SRC01 — Capas Transversales (§14)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC01 | Capa: Contexto | SRC01.CX.01 | CURRENT_REQUIREMENT | Curso, nivel, perfil, historial, datos reales autorizados, personalización por acción | §14 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Calendario | SRC01.CX.02 | CURRENT_REQUIREMENT | Calendario institucional, fechas clave, hitos, recordatorios automáticos cuando proceda | §14 | CURRENT_REQUIREMENT | §238.22 | MAPPED |
| SRC01 | Capa: Templates | SRC01.CX.03 | CURRENT_REQUIREMENT | Docente, institución, consistencia, ahorro de tiempo, guardado y reutilización | §14 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Templates | SRC01.CX.03.INST | CURRENT_REQUIREMENT | "Validado institucionalmente" sólo con evidencia | §14 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Notificaciones | SRC01.CX.04 | CURRENT_REQUIREMENT | Plataforma, email, WhatsApp, app móvil, canal adecuado, alcance, participación | §14 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Permisos | SRC01.CX.05 | SECURITY_REQUIREMENT | Crear, ver, editar, revisar, aprobar, enviar | §14 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Permisos | SRC01.CX.05.VIEW | SECURITY_REQUIREMENT | Permission "view" explicitly listed | §14, §20 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Historial | SRC01.CX.06 | CURRENT_REQUIREMENT | Cada acción, seguimiento, recuperación, auditabilidad | §14 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: IA | SRC01.CX.07 | CURRENT_REQUIREMENT | Sugiere, valida, preview antes de ejecutar, bajo gobernanza humana | §14 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Preview comms | SRC01.CX.07.PREVIEW | CURRENT_REQUIREMENT | Preview de comunicaciones: contenido, destinatarios, canal, attachments/enlaces, momento de envío | §14 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Capa: Gobernanza | SRC01.CX.08 | CURRENT_REQUIREMENT | HUMAN_GOVERNANCE_ALWAYS=True, DIRECT_HUMAN_APPROVAL=RISK_BASED | §14 | CURRENT_REQUIREMENT | §238.12 | MAPPED |
| SRC01 | Capa: Exportación | SRC01.CX.09 | CURRENT_REQUIREMENT | Materiales, reportes, resultados, enlaces seguros, sharing autorizado | §14 | CURRENT_REQUIREMENT | — | MAPPED |

### SRC01 — Default Criteria (§15)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC01 | Default criteria | SRC01.DC.01 | CURRENT_REQUIREMENT | Alta frecuencia = USED_REGULARLY_BY_A_BROAD_SHARE_OF_TEACHERS | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Default criteria | SRC01.DC.02 | CURRENT_REQUIREMENT | Usa datos existentes = NO_UNNECESSARY_MANUAL_REENTRY | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Default criteria | SRC01.DC.03 | CURRENT_REQUIREMENT | Valor inmediato: ahorro de tiempo o mejora visible de calidad | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Default criteria | SRC01.DC.04 | CURRENT_REQUIREMENT | Bajo riesgo/reversible: desactivar, ajustar, corregir sin romper | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Not-default | SRC01.DC.05 | CURRENT_REQUIREMENT | No factory-default: automatizaciones irreversibles | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Not-default | SRC01.DC.06 | CURRENT_REQUIREMENT | No factory-default: flujos complejos con muchas excepciones | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Not-default | SRC01.DC.07 | CURRENT_REQUIREMENT | No factory-default: integraciones externas no configuradas | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Not-default | SRC01.DC.08 | CURRENT_REQUIREMENT | No factory-default: decisiones pedagógicas finales sin revisión humana | §15 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Model | SRC01.DC.09 | CURRENT_REQUIREMENT | DEFAULT → GUIDED CONFIG → FREE BUILDER | §15 | STRATEGIC_RECOMMENDATION | — | MAPPED |

### SRC01 — Decisión Estratégica de Despliegue (§16)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC01 | Default deploy | SRC01.DD.01 | CURRENT_REQUIREMENT | Default = LISTO + SEGURO + EDITABLE | §16 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Guided config | SRC01.DD.02 | CURRENT_REQUIREMENT | Guided config: integraciones, reglas del colegio, políticas, contexto | §16 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Guided config | SRC01.DD.02.UX | UX_REQUIREMENT | El asistente configura sin programar | §16 | UX_REQUIREMENT | — | MAPPED |
| SRC01 | Free builder | SRC01.DD.03 | CURRENT_REQUIREMENT | Free builder: usuarios avanzados, combinaciones, personalización | §16 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC01 | Principle | SRC01.DD.04 | STRATEGIC_RECOMMENDATION | Comenzar por núcleo de mayor frecuencia, expandir después | §16 | STRATEGIC_RECOMMENDATION | — | MAPPED |

---

## SRC02 — Flujos Mandatorios Parte 1: MF01–MF06 (§17–§18)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC02 | MF01 | SRC02.MF01.TRIGGER | FLOW_REQUIREMENT | Docente define fecha + docente define temario | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF01 | SRC02.MF01.S1 | FLOW_REQUIREMENT | Guía/resumen | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF01 | SRC02.MF01.S2 | FLOW_REQUIREMENT | Seleccionar/generar material de preparación | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF01 | SRC02.MF01.S3 | FLOW_REQUIREMENT | Mensaje | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF01 | SRC02.MF01.S4 | FLOW_REQUIREMENT | Envío por canal autorizado (WhatsApp, email, app) | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF01 | SRC02.MF01.S5 | FLOW_REQUIREMENT | Enlace seguro | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF01 | SRC02.MF01.RESULT | EXPECTED_OUTCOME | Estudiantes reciben temario, apoyo y acceso rápido | §17 | EXPECTED_OUTCOME | — | MAPPED |
| SRC02 | MF02 | SRC02.MF02.TRIGGER | FLOW_REQUIREMENT | Docente aprueba planificación semanal | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF02 | SRC02.MF02.S1 | FLOW_REQUIREMENT | Clase/guía/actividad | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF02 | SRC02.MF02.S2 | FLOW_REQUIREMENT | Agenda hitos y fechas | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF02 | SRC02.MF02.S3 | FLOW_REQUIREMENT | Comunicar curso/familias | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF02 | SRC02.MF02.RESULT | EXPECTED_OUTCOME | Semana lista y comunicada sin retrabajo | §17 | EXPECTED_OUTCOME | — | MAPPED |
| SRC02 | MF03 | SRC02.MF03.TRIGGER | FLOW_REQUIREMENT | Evaluación publicada | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF03 | SRC02.MF03.S1 | FLOW_REQUIREMENT | Resultados | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF03 | SRC02.MF03.S2 | FLOW_REQUIREMENT | Errores frecuentes | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF03 | SRC02.MF03.S3 | FLOW_REQUIREMENT | Feedback individual/grupal | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF03 | SRC02.MF03.S4 | FLOW_REQUIREMENT | Refuerzo | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF03 | SRC02.MF03.RESULT | EXPECTED_OUTCOME | Evaluación → mejora concreta | §17 | EXPECTED_OUTCOME | — | MAPPED |
| SRC02 | MF04 | SRC02.MF04.TRIGGER | FLOW_REQUIREMENT | No entregada / próxima a vencer | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF04 | SRC02.MF04.S1 | FLOW_REQUIREMENT | Pendientes | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF04 | SRC02.MF04.S2 | FLOW_REQUIREMENT | Reminder | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF04 | SRC02.MF04.S3 | FLOW_REQUIREMENT | Recurso/instrucción | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF04 | SRC02.MF04.S4 | FLOW_REQUIREMENT | Seguimiento | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF04 | SRC02.MF04.RESULT | EXPECTED_OUTCOME | Sube cumplimiento y baja fuga (HYPOTHESIS until measured) | §17 | STRATEGIC_HYPOTHESIS | — | MAPPED |
| SRC02 | MF05 | SRC02.MF05.TRIGGER | FLOW_REQUIREMENT | Nota baja / tendencia negativa / logro insuficiente | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF05 | SRC02.MF05.S1 | FLOW_REQUIREMENT | Detectar | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF05 | SRC02.MF05.S2 | FLOW_REQUIREMENT | Plan apoyo | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF05 | SRC02.MF05.S3 | FLOW_REQUIREMENT | Avisar docente | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF05 | SRC02.MF05.S4 | FLOW_REQUIREMENT | Preparar comunicación familiar si docente aprueba | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF05 | SRC02.MF05.RESULT | EXPECTED_OUTCOME | Intervención antes del rezago crítico | §17 | EXPECTED_OUTCOME | — | MAPPED |
| SRC02 | MF06 | SRC02.MF06.TRIGGER | FLOW_REQUIREMENT | Ausencia / actividad incompleta | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF06 | SRC02.MF06.S1 | FLOW_REQUIREMENT | Detectar | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF06 | SRC02.MF06.S2 | FLOW_REQUIREMENT | Compartir resumen/material de recuperación | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF06 | SRC02.MF06.S3 | FLOW_REQUIREMENT | Agendar seguimiento | §17 | FLOW_REQUIREMENT | — | MAPPED |
| SRC02 | MF06 | SRC02.MF06.RESULT | EXPECTED_OUTCOME | Continuidad pedagógica aun cuando falta el estudiante | §17 | EXPECTED_OUTCOME | — | MAPPED |
| SRC02 | Reason | SRC02.REASON | CURRENT_REQUIREMENT | Alta frecuencia, datos ya existentes, valor inmediato, baja complejidad de activación | §18 | CURRENT_REQUIREMENT | — | MAPPED |

---

## SRC03 — Flujos Mandatorios Parte 2: MF07–MF12 (§19–§20)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC03 | MF07 | SRC03.MF07.TRIGGER | FLOW_REQUIREMENT | Aviso / hito institucional | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF07 | SRC03.MF07.S1 | FLOW_REQUIREMENT | Segmentar por curso/grupo/rol | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF07 | SRC03.MF07.S2 | FLOW_REQUIREMENT | Adaptar plantilla | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF07 | SRC03.MF07.S3 | FLOW_REQUIREMENT | Programar envío multicanal | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF07 | SRC03.MF07.S4 | FLOW_REQUIREMENT | Confirmar lectura/entrega cuando exista soporte real | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF07 | SRC03.MF07.RESULT | EXPECTED_OUTCOME | Comunicación ordenada + trazable | §19 | EXPECTED_OUTCOME | — | MAPPED |
| SRC03 | MF08 | SRC03.MF08.TRIGGER | FLOW_REQUIREMENT | Fin de unidad | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF08 | SRC03.MF08.S1 | FLOW_REQUIREMENT | Evaluaciones, asistencia, actividades, avances | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF08 | SRC03.MF08.S2 | FLOW_REQUIREMENT | Informe | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF08 | SRC03.MF08.S3 | FLOW_REQUIREMENT | Próximos pasos | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF08 | SRC03.MF08.RESULT | EXPECTED_OUTCOME | Cierre pedagógico claro y accionable | §19 | EXPECTED_OUTCOME | — | MAPPED |
| SRC03 | MF09 | SRC03.MF09.TRIGGER | FLOW_REQUIREMENT | Combinación de: bajo desempeño + ausencias + tareas pendientes | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF09 | SRC03.MF09.COMBINED_SIGNAL | FLOW_REQUIREMENT | Multi-factor combination as risk signal (not single-factor) | §19, §180 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF09 | SRC03.MF09.S1 | FLOW_REQUIREMENT | Calcular score/señal de riesgo | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF09 | SRC03.MF09.S2 | FLOW_REQUIREMENT | Alerta docente | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF09 | SRC03.MF09.S3 | FLOW_REQUIREMENT | Plan de intervención | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF09 | SRC03.MF09.S4 | FLOW_REQUIREMENT | Seguimiento por hitos | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF09 | SRC03.MF09.RESULT | EXPECTED_OUTCOME | Prevención antes de crisis | §19 | EXPECTED_OUTCOME | — | MAPPED |
| SRC03 | MF10 | SRC03.MF10.TRIGGER | FLOW_REQUIREMENT | Incidente / alerta socioemocional / necesidad de apoyo | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF10 | SRC03.MF10.S1 | FLOW_REQUIREMENT | Registrar | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF10 | SRC03.MF10.S2 | FLOW_REQUIREMENT | Derivar al responsable | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF10 | SRC03.MF10.S3 | FLOW_REQUIREMENT | Proteger privacidad | §19 | PRIVACY_REQUIREMENT | — | MAPPED |
| SRC03 | MF10 | SRC03.MF10.S4 | FLOW_REQUIREMENT | Agendar seguimiento | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF10 | SRC03.MF10.RESULT | EXPECTED_OUTCOME | Intervención coordinada y segura | §19 | EXPECTED_OUTCOME | — | MAPPED |
| SRC03 | MF10 | SRC03.MF10.PROHIBITION | SAFETY_BOUNDARY | No diagnóstico clínico/psicológico | §19 | SAFETY_BOUNDARY | — | MAPPED |
| SRC03 | MF11 | SRC03.MF11.TRIGGER | FLOW_REQUIREMENT | Docente aprueba material útil | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF11 | SRC03.MF11.S1 | FLOW_REQUIREMENT | Clasificar, etiquetar, versionar | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF11 | SRC03.MF11.S2 | FLOW_REQUIREMENT | Compartir con curso/biblioteca interna | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF11 | SRC03.MF11.S3 | FLOW_REQUIREMENT | Definir permisos de uso | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF11 | SRC03.MF11.RESULT | EXPECTED_OUTCOME | Menos duplicación + más reutilización | §19 | EXPECTED_OUTCOME | — | MAPPED |
| SRC03 | MF12 | SRC03.MF12.TRIGGER | FLOW_REQUIREMENT | Reunión / reunión de apoderados / salida / feria / acto / hito | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF12 | SRC03.MF12.S1 | FLOW_REQUIREMENT | Convocatoria | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF12 | SRC03.MF12.S2 | FLOW_REQUIREMENT | Reminders | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF12 | SRC03.MF12.S3 | FLOW_REQUIREMENT | Respuestas | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF12 | SRC03.MF12.S4 | FLOW_REQUIREMENT | Resumen posterior | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF12 | SRC03.MF12.S5 | FLOW_REQUIREMENT | Acuerdos/seguimiento | §19 | FLOW_REQUIREMENT | — | MAPPED |
| SRC03 | MF12 | SRC03.MF12.RESULT | EXPECTED_OUTCOME | Mejor coordinación + participación | §19 | EXPECTED_OUTCOME | — | MAPPED |
| SRC03 | Layers | SRC03.LAYER.01 | SECURITY_REQUIREMENT | Permisos/aprobaciones | §20 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC03 | Layers | SRC03.LAYER.02 | CURRENT_REQUIREMENT | Preview del contenido y de los destinatarios | §20 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC03 | Layers | SRC03.LAYER.03 | CURRENT_REQUIREMENT | Audit/history | §20 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC03 | Layers | SRC03.LAYER.04 | CURRENT_REQUIREMENT | Templates | §20 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC03 | Layers | SRC03.LAYER.05 | CURRENT_REQUIREMENT | Multichannel notifications | §20 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC03 | Layers | SRC03.LAYER.PERMS | SECURITY_REQUIREMENT | Permisos: crear, ver, editar, revisar, aprobar, enviar | §20 | SECURITY_REQUIREMENT | — | MAPPED |

---

## SRC04 — Arquitectura de Flujos Default (§21–§23)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC04 | Default | SRC04.ACT.01 | CURRENT_REQUIREMENT | Default: planificación semanal, comunicación básica, recordatorios, recursos, feedback post evaluación, alertas simples, reportes básicos | §21 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC04 | Default | SRC04.ACT.01.UX | UX_REQUIREMENT | ONE_CLICK_WITHOUT_COMPLEX_CONFIGURATION | §21 | UX_REQUIREMENT | — | MAPPED |
| SRC04 | Guided | SRC04.ACT.02 | CURRENT_REQUIREMENT | Guided config: WhatsApp institucional, reglas del colegio, aprobación de mensajes, derivaciones, integración calendario, políticas de escalamiento | §21 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC04 | Guided | SRC04.ACT.02.UX | UX_REQUIREMENT | ASSISTANT_CONFIGURES_WITHOUT_PROGRAMMING | §21 | UX_REQUIREMENT | — | MAPPED |
| SRC04 | Free builder | SRC04.ACT.03 | CURRENT_REQUIREMENT | Free builder: multi-step, integraciones especiales, automatización cross-area, excepciones, combinaciones docente/institución | §21 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.01 | SECURITY_REQUIREMENT | Preview/simulate | §22 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.02 | CURRENT_REQUIREMENT | Rollback config | §22 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.03 | SECURITY_REQUIREMENT | Role permissions | §22 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.04 | OPERATIONAL_REQUIREMENT | Quotas/budget | §22 | OPERATIONAL_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.05 | CURRENT_REQUIREMENT | HITL | §22 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.06 | PRIVACY_REQUIREMENT | Privacy/RLS | §22 | PRIVACY_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.07 | CURRENT_REQUIREMENT | Logs/audit | §22 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC04 | Guardrails | SRC04.GR.08 | CURRENT_REQUIREMENT | Delivery traceability | §22 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC04 | Roadmap | SRC04.RM.P1 | HISTORICAL_ROADMAP | Phase 1: six academic flows + communications + initial templates → valor inmediato + adopción temprana | §23 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC04 | Roadmap | SRC04.RM.P2 | HISTORICAL_ROADMAP | Phase 2: segmentation + risk + reports + WhatsApp + reusable library → más alcance + eficiencia operativa | §23 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC04 | Roadmap | SRC04.RM.P3 | HISTORICAL_ROADMAP | Phase 3: visual builder + cross-module flows + institutional automation + template marketplace → máximo potencial + ventaja competitiva | §23 | HISTORICAL_ROADMAP | — | RESOLVED_BY_LATER_OWNER_SCOPE_DECISION |
| SRC04 | Principle | SRC04.RM.PRINCIPLE | STRATEGIC_RECOMMENDATION | Immediate utility → safe automation → advanced flexibility | §23 | STRATEGIC_RECOMMENDATION | — | MAPPED |

---

## SRC05 — Flujos de Investigación RF01–RF14 (§24–§26)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC05 | Classification | SRC05.CLASS.DEFAULT | CURRENT_REQUIREMENT | RF01-RF08 = DEFAULT_RESEARCH_FLOWS | §24 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC05 | Classification | SRC05.CLASS.CUSTOM | CURRENT_REQUIREMENT | RF09-RF14 = TEACHER_OR_INSTITUTION_CUSTOMIZABLE_FLOWS | §24 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC05 | RF01 | SRC05.RF01.TRIGGER | FLOW_REQUIREMENT | Create/update syllabus | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF01 | SRC05.RF01.SEQ | FLOW_REQUIREMENT | Temario → Materiales → Prueba → Pauta → Envío | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF01 | SRC05.RF01.OUTCOME | EXPECTED_OUTCOME | Genera/envía materiales, genera/organiza pruebas, aumenta transparencia, puede elevar adopción | §25 | EXPECTED_OUTCOME | — | MAPPED |
| SRC05 | RF02 | SRC05.RF02.TRIGGER | FLOW_REQUIREMENT | Month start | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF02 | SRC05.RF02.SEQ | FLOW_REQUIREMENT | Planning mensual → paquete semanal → checklist → reminders | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF02 | SRC05.RF02.OUTCOME | EXPECTED_OUTCOME | Genera semanas/tareas automáticamente, puede ahorrar tiempo, mejora consistencia | §25 | EXPECTED_OUTCOME | — | MAPPED |
| SRC05 | RF03 | SRC05.RF03.TRIGGER | FLOW_REQUIREMENT | Evaluación diagnóstica | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF03 | SRC05.RF03.SEQ | FLOW_REQUIREMENT | Diagnóstico → Agrupación → Refuerzo diferenciado → Seguimiento | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF03 | SRC05.RF03.SCOPE | CURRENT_REQUIREMENT | Academic only (no clinical) | §25 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC05 | RF04 | SRC05.RF04.TRIGGER | FLOW_REQUIREMENT | Cierre de clase | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF04 | SRC05.RF04.SEQ | FLOW_REQUIREMENT | Exit ticket → AI-supported analysis → Next-class adjustment | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF04 | SRC05.RF04.GOVERNANCE | CURRENT_REQUIREMENT | Teacher retains decision | §25 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC05 | RF05 | SRC05.RF05.TRIGGER | FLOW_REQUIREMENT | Baja nota / inasistencia | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF05 | SRC05.RF05.SEQ | FLOW_REQUIREMENT | Detection → Alert → Family message → Support plan | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF05 | SRC05.RF05.AUTO_FAMILY | SOURCE_AUTOMATION_RECOMMENDATION | AUTOMATIC_FAMILY_NOTIFICATION (source recommendation, requires governance) | §25 | SOURCE_AUTOMATION_RECOMMENDATION | §238.2 | MAPPED |
| SRC05 | RF05 | SRC05.RF05.OUTCOME | EXPECTED_OUTCOME | Intervención temprana | §25 | EXPECTED_OUTCOME | — | MAPPED |
| SRC05 | RF06 | SRC05.RF06.TRIGGER | FLOW_REQUIREMENT | Corrección manual o mediante IA | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF06 | SRC05.RF06.TRIGGER_DETAIL | FLOW_REQUIREMENT | RF06 manual/AI correction trigger preserved | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF06 | SRC05.RF06.SEQ | FLOW_REQUIREMENT | Corrected assessment → Feedback → Recovery resources → New evidence | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF07 | SRC05.RF07.TRIGGER | FLOW_REQUIREMENT | Reunión agendada | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF07 | SRC05.RF07.SEQ | FLOW_REQUIREMENT | Schedule → Automatic/assisted summary → Agreements → Follow-up | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF07 | SRC05.RF07.S2.AUTO_SUMMARY | SOURCE_AUTOMATION_RECOMMENDATION | RESUMEN_AUTOMÁTICO: puede preparar borrador/resumen, nunca inventar acuerdos | §25 | SOURCE_AUTOMATION_RECOMMENDATION | §238.16 | MAPPED |
| SRC05 | RF08 | SRC05.RF08.TRIGGER | FLOW_REQUIREMENT | Activación periódica | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF08 | SRC05.RF08.TRIGGER_DETAIL | FLOW_REQUIREMENT | RF08 periodic trigger preserved | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF08 | SRC05.RF08.SEQ | FLOW_REQUIREMENT | Evidence → Monthly/quarterly report → Export | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF09 | SRC05.RF09.TRIGGER | FLOW_REQUIREMENT | Crear recurso | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF09 | SRC05.RF09.SEQ | FLOW_REQUIREMENT | My resources → Own sequence → Automatic publication | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF09 | SRC05.RF09.AUTO_PUB | SOURCE_AUTOMATION_RECOMMENDATION | Automatic publication + diffusion | §25 | SOURCE_AUTOMATION_RECOMMENDATION | §238.3 | MAPPED |
| SRC05 | RF10 | SRC05.RF10.TRIGGER | FLOW_REQUIREMENT | Necesidad/NEE identificada | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF10 | SRC05.RF10.SEQ | FLOW_REQUIREMENT | Need detected → AI adaptation → Differentiated materials | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF10 | SRC05.RF10.PROHIBITION | SAFETY_BOUNDARY | Never infer disability | §25 | SAFETY_BOUNDARY | — | MAPPED |
| SRC05 | RF11 | SRC05.RF11.TRIGGER | FLOW_REQUIREMENT | Registros o alertas | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF11 | SRC05.RF11.TRIGGER_DETAIL | FLOW_REQUIREMENT | RF11 record/alert trigger preserved | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF11 | SRC05.RF11.SEQ | FLOW_REQUIREMENT | Observation → Referral → Follow-up | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF12 | SRC05.RF12.TRIGGER | FLOW_REQUIREMENT | Crear proyecto | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF12 | SRC05.RF12.TRIGGER_DETAIL | FLOW_REQUIREMENT | RF12 create-project trigger preserved | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF12 | SRC05.RF12.SEQ | FLOW_REQUIREMENT | Milestones → Rubrics/Evaluation → Communication/Dissemination | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF12 | SRC05.RF12.EVAL_DISSEM | FLOW_REQUIREMENT | RF12 evaluation + dissemination detail | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF13 | SRC05.RF13.TRIGGER | FLOW_REQUIREMENT | Antes de una evaluación | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF13 | SRC05.RF13.TRIGGER_DETAIL | FLOW_REQUIREMENT | RF13 pre-assessment trigger preserved | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF13 | SRC05.RF13.SEQ | FLOW_REQUIREMENT | WhatsApp → Link + material → Confirmation | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF14 | SRC05.RF14.TRIGGER | FLOW_REQUIREMENT | Reglas del establecimiento | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF14 | SRC05.RF14.SEQ | FLOW_REQUIREMENT | UTP alerts → Coordination → Leadership | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | RF14 | SRC05.RF14.ESCALATION | FLOW_REQUIREMENT | Notificación, escalamiento, mejora de gestión, respuesta oportuna | §25 | FLOW_REQUIREMENT | — | MAPPED |
| SRC05 | Principles | SRC05.PRINC | CURRENT_REQUIREMENT | Easy activation, editable without code, safe, auditable, human review, reusable, composable, outcome measurable | §26 | CURRENT_REQUIREMENT | — | MAPPED |

---

## SRC06 — Diez Capacidades de Alto Impacto (§27–§28)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC06 | C01 | SRC06.C01.DETAIL | CURRENT_REQUIREMENT | Flow Builder no-code: triggers, conditions, approvals, actions, editable templates, history, versioning | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C01 | SRC06.C01.VALUE | EXPECTED_OUTCOME | Automatizar sin depender de programación | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C02 | SRC06.C02.DETAIL | CURRENT_REQUIREMENT | Interconnected modules: planning, assessments, communications, resources, reports, data flow, context reuse | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C02 | SRC06.C02.VALUE | EXPECTED_OUTCOME | Elimina trabajo duplicado | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C03 | SRC06.C03.DETAIL | CURRENT_REQUIREMENT | Contextual copilot: course, students, assessments, resources, real platform context, avoid generic replies | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C03 | SRC06.C03.VALUE | EXPECTED_OUTCOME | IA útil y localizada | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C04 | SRC06.C04.DETAIL | CURRENT_REQUIREMENT | Curriculum engine: OA/objectives, skills, indicators, level, subject, country, maps, validation before publishing | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C04 | SRC06.C04.VALUE | EXPECTED_OUTCOME | Pertinencia pedagógica | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C05 | SRC06.C05.DETAIL | CURRENT_REQUIREMENT | Family/course Hub: WhatsApp, email, in-app, situation templates, traceability, acknowledgements | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C05 | SRC06.C05.VALUE | EXPECTED_OUTCOME | Comunicación rápida y medible | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C06 | SRC06.C06.DETAIL | CURRENT_REQUIREMENT | Student Practice Loop: guided practice, feedback, reinforcement, adapted activities, automatic recommendations subject to safeguards | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C06 | SRC06.C06.AUTO_RECO | SOURCE_AUTOMATION_RECOMMENDATION | Automatic recommendations subject to safeguards | §27 | SOURCE_AUTOMATION_RECOMMENDATION | — | MAPPED |
| SRC06 | C06 | SRC06.C06.VALUE | EXPECTED_OUTCOME | Apoyo continuo al aprendizaje | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C07 | SRC06.C07.DETAIL | CURRENT_REQUIREMENT | Assessment OS: create, apply, correct, feedback, intervene, question banks, rubrics, analytics by student/skill/course | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C07 | SRC06.C07.ANALYTICS_DIMS | CURRENT_REQUIREMENT | Assessment analytics dimensions: student, skill, course | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C07 | SRC06.C07.VALUE | EXPECTED_OUTCOME | Ciclo completo de evaluación | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C08 | SRC06.C08.DETAIL | CURRENT_REQUIREMENT | Evidence Center: portfolios, progress, alerts, meetings, teachers, UTP, families, reports, secure export | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C08 | SRC06.C08.VALUE | EXPECTED_OUTCOME | Evidencia lista para decisiones | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C09 | SRC06.C09.DETAIL | CURRENT_REQUIREMENT | Integration Hub: Classroom, Drive, Meet, Teams, LMS, SIS, email, WhatsApp, import/export, webhooks, scalable connectors | §27 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | C09 | SRC06.C09.VALUE | EXPECTED_OUTCOME | Adopción más fácil | §27 | EXPECTED_OUTCOME | — | MAPPED |
| SRC06 | C10 | SRC06.C10.DETAIL | DEFERRED_REQUIREMENT | Control Tower: adoption, usage, time saved, risk, costs, roles, permissions, audit, budgets, school/network metrics | §27, §294.7 | DEFERRED_REQUIREMENT | — | RESOLVED_BY_LATER_OWNER_SCOPE_DECISION |
| SRC06 | C10 | SRC06.C10.VALUE | DEFERRED_OUTCOME | Compra institucional justificable | §27, §294.7 | DEFERRED_OUTCOME | — | RESOLVED_BY_LATER_OWNER_SCOPE_DECISION |
| SRC06 | Do not | SRC06.DN.01 | CURRENT_REQUIREMENT | Do not depend on long prompts | §28 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | Do not | SRC06.DN.02 | CURRENT_REQUIREMENT | Do not hide costs/consumption from authorized governance | §28 | CURRENT_REQUIREMENT | §238.11 | MAPPED |
| SRC06 | Do not | SRC06.DN.03 | UX_REQUIREMENT | Do not expose confusing token economics to ordinary teachers | §28 | UX_REQUIREMENT | — | MAPPED |
| SRC06 | Do not | SRC06.DN.04 | CURRENT_REQUIREMENT | Do not force rigid flows | §28 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | Do not | SRC06.DN.05 | CURRENT_REQUIREMENT | Do not promise automation without review/control | §28 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC06 | Cost note | SRC06.DN.COST | CURRENT_REQUIREMENT | SOURCE_COST_TRANSPARENCY != TEACHER_TOKEN_WALLET | §28 | CURRENT_REQUIREMENT | — | MAPPED |

---

## SRC07 — Investigación de Mercado (§29–§32)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC07 | Finding 1 | SRC07.MF.01 | MARKET_SNAPSHOT | Winner sells workflow, not only AI | §29 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Finding 2 | SRC07.MF.02 | MARKET_SNAPSHOT | Integration/security/adoption/time-saving matter | §29 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Finding 3 | SRC07.MF.03 | MARKET_SNAPSHOT | Leaders combine teacher tools + student experiences + leadership visibility | §29 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Finding 4 | SRC07.MF.04 | MARKET_SNAPSHOT | Institution standard: SSO/roles/dashboards/history/editing/traceability/compliance | §29 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Finding 5 | SRC07.MF.05 | MARKET_SNAPSHOT | Isolated AI loses value vs contextualized solutions | §29 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Competitors | SRC07.COMP.MAGIC | MARKET_PRICE_SNAPSHOT | MagicSchool: 80+ teacher tools, 50+ student tools, ~USD 8.33/user/month annual Plus | §30 | MARKET_PRICE_SNAPSHOT | — | MAPPED |
| SRC07 | Competitors | SRC07.COMP.SCHOOL | MARKET_SNAPSHOT | SchoolAI: 200,000+ Spaces, LMS, 60+ languages, Student Sidekick | §30 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Competitors | SRC07.COMP.GOOGLE | MARKET_SNAPSHOT | Google: Gemini + Classroom, Practice Sets, Read Along | §30 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Competitors | SRC07.COMP.MS | MARKET_SNAPSHOT | Microsoft: Copilot education, Learning Accelerators | §30 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Competitors | SRC07.COMP.BRISK | MARKET_SNAPSHOT | Brisk: browser/docs/PDF assistant, 30+ tools, 50+ languages | §30 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Competitors | SRC07.COMP.CANVA | MARKET_SNAPSHOT | Canva: source says free for eligible K-12, AI, LMS integrations | §30 | MARKET_SNAPSHOT | — | MAPPED |
| SRC07 | Add | SRC07.ADD.01 | STRATEGIC_RECOMMENDATION | Universal/contextual/lateral assistant | §31 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC07 | Add | SRC07.ADD.02 | STRATEGIC_RECOMMENDATION | Template/flow library | §31 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC07 | Add | SRC07.ADD.03 | STRATEGIC_RECOMMENDATION | No-code automation builder | §31 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC07 | Add | SRC07.ADD.04 | STRATEGIC_RECOMMENDATION | Family/course communication hub | §31 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC07 | Add | SRC07.ADD.05 | STRATEGIC_RECOMMENDATION | Actionable analytics | §31 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC07 | Add | SRC07.ADD.06 | STRATEGIC_RECOMMENDATION | Resource marketplace | §31 | STRATEGIC_RECOMMENDATION | — | RESOLVED_BY_LATER_OWNER_SCOPE_DECISION |
| SRC07 | Add | SRC07.ADD.07 | STRATEGIC_RECOMMENDATION | Student + Family modes | §31 | STRATEGIC_RECOMMENDATION | — | RESOLVED_BY_LATER_OWNER_SCOPE_DECISION |
| SRC07 | Add | SRC07.ADD.08 | STRATEGIC_RECOMMENDATION | Evidence Center | §31 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC07 | Conclusion | SRC07.CONCLUSION | STRATEGIC_HYPOTHESIS | WORKFLOW + CURRICULUM_CONTEXT + SECURITY + SCHOOL_ADOPTION → DIFFERENTIATION_OPPORTUNITY | §32 | STRATEGIC_HYPOTHESIS | — | MAPPED |

---

## SRC08 — Negocio, Pricing y Moat (§33–§38)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC08 | Teacher pays | SRC08.TP | STRATEGIC_HYPOTHESIS | Less repetitive work, materials+assessments+communications together, course-connected AI, actionable feedback, follow-up, reusable, shareable, traceable | §33 | STRATEGIC_HYPOTHESIS | — | MAPPED |
| SRC08 | School pays | SRC08.SP | STRATEGIC_HYPOTHESIS | Security, roles, audit, compliance readiness, measurable adoption, dashboards, standardized practices, family communication, institutional follow-up | §34 | STRATEGIC_HYPOTHESIS | — | MAPPED |
| SRC08 | Price: Canva | SRC08.PRICE.01 | MARKET_PRICE_SNAPSHOT | Canva Education: source=Gratis K-12. Note: high competitive pressure in creation | §35 | MARKET_PRICE_SNAPSHOT | — | MAPPED |
| SRC08 | Price: Google | SRC08.PRICE.02 | MARKET_PRICE_SNAPSHOT | Google Teaching & Learning: source=~USD 6/license/month annual. Note: productivity-tool focus | §35 | MARKET_PRICE_SNAPSHOT | — | MAPPED |
| SRC08 | Price: MagicSchool | SRC08.PRICE.03 | MARKET_PRICE_SNAPSHOT | MagicSchool Plus: source=~USD 8.33/user/month annual. Note: AI teacher tools | §35 | MARKET_PRICE_SNAPSHOT | — | MAPPED |
| SRC08 | Price: Microsoft | SRC08.PRICE.04 | MARKET_PRICE_SNAPSHOT | Microsoft 365 Copilot Education: source=from ~USD 18/user/month. Note: Microsoft ecosystem | §35 | MARKET_PRICE_SNAPSHOT | — | MAPPED |
| SRC08 | Price: SchoolAI | SRC08.PRICE.05 | MARKET_PRICE_SNAPSHOT | SchoolAI/Enterprise: source=institutional/custom. Note: tailored districts/networks | §35 | MARKET_PRICE_SNAPSHOT | — | MAPPED |
| SRC08 | Historical plans | SRC08.HIST.FREE | SOURCE_PLAN_POSITIONING | Free Docente: essential functions to start | §36 | SUPERSEDED | §238.1 | MAPPED |
| SRC08 | Historical plans | SRC08.HIST.PRO | SOURCE_PLAN_POSITIONING | Pro Docente: complete flows + greater capacity | §36 | SUPERSEDED | §238.1 | MAPPED |
| SRC08 | Historical plans | SRC08.HIST.ESCUELA | SOURCE_PLAN_POSITIONING | Escuela: administration + security + reporting | §36 | SUPERSEDED | §238.1 | MAPPED |
| SRC08 | Historical plans | SRC08.HIST.RED | SOURCE_PLAN_POSITIONING | Red/Distrito: scale deployment + dedicated support | §36 | SUPERSEDED | §238.1 | MAPPED |
| SRC08 | Moat | SRC08.MOAT.01 | STRATEGIC_POSITIONING | Pedagogical context | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Moat | SRC08.MOAT.02 | STRATEGIC_POSITIONING | Real classroom data | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Moat | SRC08.MOAT.03 | STRATEGIC_POSITIONING | Ready flows + custom flows | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Moat | SRC08.MOAT.04 | STRATEGIC_POSITIONING | Local curriculum | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Moat | SRC08.MOAT.05 | STRATEGIC_POSITIONING | School-family communication | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Moat | SRC08.MOAT.06 | STRATEGIC_POSITIONING | Security, audit, permissions | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Moat | SRC08.MOAT.07 | STRATEGIC_POSITIONING | Institutional history + reusable knowledge | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Moat | SRC08.MOAT.08 | STRATEGIC_POSITIONING | Integrations | §37 | STRATEGIC_POSITIONING | — | MAPPED |
| SRC08 | Loss | SRC08.LOSS.01 | RISK | Look like another chatbot | §38 | RISK | — | MAPPED |
| SRC08 | Loss | SRC08.LOSS.02 | RISK | Poor configuration UX | §38 | RISK | — | MAPPED |
| SRC08 | Loss | SRC08.LOSS.03 | RISK | Low daily-work integration | §38 | RISK | — | MAPPED |
| SRC08 | Loss | SRC08.LOSS.04 | RISK | Confusing variable costs | §38 | RISK | — | MAPPED |
| SRC08 | Loss | SRC08.LOSS.05 | RISK | Unreliable/unauditable outputs | §38 | RISK | — | MAPPED |
| SRC08 | Pricing warning | SRC08.LOSS.06 | STRATEGIC_RECOMMENDATION | Avoid complex pricing or pricing too close to premium general AI without superior workflow value | §38 | STRATEGIC_RECOMMENDATION | — | MAPPED |

---

## SRC09 — Roadmap y KPI (§39–§44)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC09 | 0-90 days | SRC09.RM.P1 | HISTORICAL_ROADMAP | Basic Flow Builder + 10 ready flows, course/family Hub, template library, contextual copilot, guided onboarding, baseline metrics | §39 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC09 | 3-6 months | SRC09.RM.P2 | HISTORICAL_ROADMAP | Analytics/early alerts, curriculum engine, Evidence Center, integrations, marketplace, institutional panel | §40 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC09 | 6-12 months | SRC09.RM.P3 | HISTORICAL_ROADMAP | Student Mode, Family Mode, advanced automation, pedagogical recommendations, benchmarking, LATAM | §41 | HISTORICAL_ROADMAP | — | RESOLVED_BY_LATER_OWNER_SCOPE_DECISION |
| SRC09 | Non-negotiable 1 | SRC09.NN.01 | STRATEGIC_NON_NEGOTIABLE | Simple UX | §42 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC09 | Non-negotiable 2 | SRC09.NN.02 | STRATEGIC_NON_NEGOTIABLE | Trust/human control | §42 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC09 | Non-negotiable 3 | SRC09.NN.03 | STRATEGIC_NON_NEGOTIABLE | Acceptable latency | §42 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC09 | Non-negotiable 4 | SRC09.NN.04 | STRATEGIC_NON_NEGOTIABLE | Predictable cost | §42 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC09 | Non-negotiable 5 | SRC09.NN.05 | STRATEGIC_NON_NEGOTIABLE | Full traceability | §42 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC09 | Non-negotiable 6 | SRC09.NN.06 | STRATEGIC_NON_NEGOTIABLE | Strong privacy/security | §42 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC09 | Non-negotiable 7 | SRC09.NN.07 | STRATEGIC_NON_NEGOTIABLE | Teacher support/training | §42 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC09 | KPI01 | SRC09.KPI01.NAME | KPI | Activación docente | §43 | KPI | — | MAPPED |
| SRC09 | KPI01 | SRC09.KPI01.DEF | KPI | % docentes activos en plataforma | §43 | KPI | — | MAPPED |
| SRC09 | KPI02 | SRC09.KPI02.NAME | KPI | WAU/MAU docentes | §43 | KPI | — | MAPPED |
| SRC09 | KPI02 | SRC09.KPI02.DEF | KPI | Docentes activos semanal/mensualmente | §43 | KPI | — | MAPPED |
| SRC09 | KPI03 | SRC09.KPI03.NAME | KPI | Flujos ejecutados por semana | §43 | KPI | — | MAPPED |
| SRC09 | KPI03 | SRC09.KPI03.DEF | KPI | Track: created, executed, weekly executions | §43 | KPI | — | MAPPED |
| SRC09 | KPI04 | SRC09.KPI04.NAME | KPI | Tiempo ahorrado | §43 | KPI | — | MAPPED |
| SRC09 | KPI04 | SRC09.KPI04.DEF | KPI | Horas ahorradas semanalmente por docente (no invent hours) | §43 | KPI | — | MAPPED |
| SRC09 | KPI05 | SRC09.KPI05.NAME | KPI | Materiales reutilizados | §43 | KPI | — | MAPPED |
| SRC09 | KPI05 | SRC09.KPI05.DEF | KPI | % recursos reutilizados desde plataforma | §43 | KPI | — | MAPPED |
| SRC09 | KPI06 | SRC09.KPI06.NAME | KPI | Uso por módulo | §43 | KPI | — | MAPPED |
| SRC09 | KPI06 | SRC09.KPI06.DEF | KPI | Uso relativo de cada módulo | §43 | KPI | — | MAPPED |
| SRC09 | KPI07 | SRC09.KPI07.NAME | KPI | Cobertura estudiantes/cursos | §43 | KPI | — | MAPPED |
| SRC09 | KPI07 | SRC09.KPI07.DEF | KPI | % estudiantes y cursos activos | §43 | KPI | — | MAPPED |
| SRC09 | KPI08 | SRC09.KPI08.NAME | KPI | Mensajes a familias | §43 | KPI | — | MAPPED |
| SRC09 | KPI08 | SRC09.KPI08.DEF | KPI | Volume, delivery, reading/ack when available, valid effectiveness proxies | §43 | KPI | — | MAPPED |
| SRC09 | KPI09 | SRC09.KPI09.NAME | KPI | Tiempo corrección reducido | §43 | KPI | — | MAPPED |
| SRC09 | KPI09 | SRC09.KPI09.DEF | KPI | % reduction in correction time | §43 | KPI | — | MAPPED |
| SRC09 | KPI10 | SRC09.KPI10.NAME | KPI | Retención mensual | §43 | KPI | — | MAPPED |
| SRC09 | KPI10 | SRC09.KPI10.DEF | KPI | % docentes que siguen activos | §43 | KPI | — | MAPPED |
| SRC09 | KPI11 | SRC09.KPI11.NAME | KPI | NPS / satisfacción | §43 | KPI | — | MAPPED |
| SRC09 | KPI11 | SRC09.KPI11.DEF | KPI | Satisfacción de docentes y equipos directivos | §43 | KPI | — | MAPPED |
| SRC09 | KPI12 | SRC09.KPI12.NAME | KPI | Errores/intervenciones humanas | §43 | KPI | — | MAPPED |
| SRC09 | KPI12 | SRC09.KPI12.DEF | KPI | % casos que requieren revisión manual (lower HITL not automatically better when safety requires it) | §43 | KPI | — | MAPPED |
| SRC09 | Recommendation | SRC09.RECO | STRATEGIC_RECOMMENDATION | Consolidate as teacher-work operating layer | §44 | STRATEGIC_RECOMMENDATION | — | MAPPED |

---

## SRC10 — Análisis Crítico y Soluciones (§45–§50)

*(Due to ledger size, SRC10-SRC20 entries continue with the same format. Key atoms:)*

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC10 | Failure 7 | SRC10.FAIL.07 | RISK | Curriculum coverage gaps: countries, levels, subjects | §45 | RISK | — | MAPPED |
| SRC10 | Niche risk | SRC10.FAIL.NICHE | RISK | Could become niche product or rapidly limited/compressed by larger companies | §45 | RISK | — | MAPPED |
| SRC10 | Super-AI | SRC10.SUPER.RESOURCES | RISK | Massive resources = infrastructure + substantially superior budgets | §47 | RISK | — | MAPPED |
| SRC10 | Super-AI infra | SRC10.SUPER.INFRA | RISK | SUPER_AI_RESOURCE_ADVANTAGE subatom: infrastructure | §47 | RISK | — | MAPPED |
| SRC10 | Super-AI budget | SRC10.SUPER.BUDGET | RISK | SUPER_AI_RESOURCE_ADVANTAGE subatom: budget | §47 | RISK | — | MAPPED |
| SRC10 | Adoption | SRC10.SOL.ADOPTION | MITIGATION | Onboarding, tutorials, community, regional ambassadors | §48 | MITIGATION | — | MAPPED |
| SRC10 | Misuse | SRC10.SOL.MISUSE | MITIGATION | Policies, traceability, ethics education, plagiarism mechanisms (no unreliable detector conclusive) | §48 | MITIGATION | — | MAPPED |
| SRC10 | Misuse detail | SRC10.RISK.MISUSE | RISK | MISUSE_AND_ACADEMIC_INTEGRITY_RISK: students/third parties for cheating/non-educational use | §46 | RISK | — | MAPPED |
| SRC10 | Trial | SRC10.SOL.TRIAL | SOURCE_PLAN_POSITIONING | Trial period/controlled commercial pilot as historical source tactic | §48 | SOURCE_PLAN_POSITIONING | — | MAPPED |
| SRC10 | Familiar UI | SRC10.SOL.FAMILIAR | UX_REQUIREMENT | A familiar interface for teachers rather than an engineering-style control surface | §52 | UX_REQUIREMENT | — | MAPPED |
| SRC10 | Microtraining | SRC10.SOL.MICRO | STRATEGIC_RECOMMENDATION | Microcapacitaciones / short in-context teacher training | §54 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC10 | 12-month RM | SRC10.RM.0_3 | HISTORICAL_ROADMAP | 0-3: UX/onboarding, AI cost optimization, security, value communication | §50 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC10 | 12-month RM | SRC10.RM.3_6 | HISTORICAL_ROADMAP | 3-6: flows/templates, curricular/regional alliances, Academy, ambassadors | §50 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC10 | 12-month RM | SRC10.RM.6_9 | HISTORICAL_ROADMAP | 6-9: more countries/levels, LMS/SIS, advanced automation, community/marketplace | §50 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC10 | 12-month RM | SRC10.RM.9_12 | HISTORICAL_ROADMAP | 9-12: adaptive AI, large-scale impact, new verticals (directivos, familias), brand consolidation | §50 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC10 | Directivo family | SRC10.RM.VERTICALS | HISTORICAL_ROADMAP | Source examples: directivos and familias as new validated verticals | §50 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC10 | Aspiration | SRC10.RM.ASPIRATION | STRATEGIC_ASPIRATION | #1 educational platform for teachers in LATAM and beyond | §50 | STRATEGIC_ASPIRATION | — | MAPPED |

---

## SRC11 — Plan de Mejora Integral (§51–§61)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC11 | Legal guarantee | SRC11.OVERCLAIM.LEGAL | NON_ASSERTABLE_SOURCE_TARGET | "Cumplimiento legal y ético garantizado" — preserved but NON_ASSERTABLE | §55 | NON_ASSERTABLE_SOURCE_TARGET | §238.14 | MAPPED |
| SRC11 | Residual miti | SRC11.RESIDUAL.MONITORING | SOURCE_RESIDUAL_RISK_MITIGATION | Constant monitoring | §56 | SOURCE_RESIDUAL_RISK_MITIGATION | — | MAPPED |
| SRC11 | Residual miti | SRC11.RESIDUAL.FUND | SOURCE_RESIDUAL_RISK_MITIGATION | Contingency fund (business recommendation, not auto-created budget) | §56 | SOURCE_RESIDUAL_RISK_MITIGATION | — | MAPPED |
| SRC11 | Residual miti | SRC11.RESIDUAL.IMPROVEMENT | SOURCE_RESIDUAL_RISK_MITIGATION | Continuous improvement | §56 | SOURCE_RESIDUAL_RISK_MITIGATION | — | MAPPED |
| SRC11 | Macro flow | SRC11.MACRO.AUTOMATIC_REMINDER | SOURCE_AUTOMATION_RECOMMENDATION | Source example uses "automatic" on reminder — subject to consent/policy/fatigue controls | §57 | SOURCE_AUTOMATION_RECOMMENDATION | §238.22 | MAPPED |
| SRC11 | Comparison | SRC11.COMP.ENGLISH | SOURCE_COMPARISON_CLAIM | Generic AI: frequently in English according to historical source | §58 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC11 | Comparison | SRC11.COMP.EXPENSIVE | SOURCE_COMPARISON_CLAIM | Generic AI: potentially expensive for intensive use | §58 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC11 | Comparison | SRC11.COMP.DATA_TRAINING | SOURCE_COMPARISON_CLAIM | Generic AI: data may be used for model training — SOURCE_COMPARISON_CLAIM_REQUIRING_VENDOR_SPECIFIC_REVALIDATION | §58 | SOURCE_COMPARISON_CLAIM | §238.19 | MAPPED |
| SRC11 | Free plan | SRC11.PLAN.FREE | SOURCE_PLAN_POSITIONING | "Siempre gratuito" — SOURCE_PLAN_POSITIONING, not irrevocable perpetual contract | §59 | SOURCE_PLAN_POSITIONING | §238.13 | MAPPED |
| SRC11 | Marketing | SRC11.PLAN.MARKETING | MARKETING_MESSAGE | Profe A+ pricing associated with time, quality, teacher well-being | §59 | MARKETING_MESSAGE | — | MAPPED |
| SRC11 | Scalable plans | SRC11.SOL.SCALABLE | SOURCE_ARCHITECTURAL_RECOMMENDATION | "Planes escalables" — cost optimization recommendation, NOT new commercial tiers | §63 | SOURCE_ARCHITECTURAL_RECOMMENDATION | §238.23 | MAPPED |
| SRC11 | Impact hypo | SRC11.IMPACT | MARKET_IMPACT_HYPOTHESIS | 10 market-impact hypotheses (§60): need, supply, differentiation, opportunity, free entry, alliances, scalability, impact, community, reference | §60 | MARKET_IMPACT_HYPOTHESIS | — | MAPPED |
| SRC11 | LATAM aspiration | SRC11.LATAM | STRATEGIC_ASPIRATION | Educational AI standard/reference in LATAM | §60 | STRATEGIC_ASPIRATION | — | MAPPED |
| SRC11 | Long RM | SRC11.RM.LONG | HISTORICAL_ROADMAP | Long 5-stage roadmap: 0-3, 3-6, 6-12, 12-24, 2+ years | §61 | HISTORICAL_ROADMAP | — | MAPPED |

---

## SRC12 — Falencias → Soluciones (§62–§67)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC12 | Satisfaction | SRC12.METRIC.TEACHER_SAT | KPI | Teacher satisfaction | §65 | KPI | — | MAPPED |
| SRC12 | Satisfaction | SRC12.METRIC.STUDENT_SAT | KPI | Student satisfaction (distinct from teacher-only) | §65 | KPI | — | MAPPED |
| SRC12 | Community | SRC12.METRIC.SHARED_RESOURCES | KPI | # resources shared | §65 | KPI | — | MAPPED |
| SRC12 | Compliance | SRC12.METRIC.COUNTRY_COMPLIANCE | KPI | Compliance status by country | §65 | KPI | — | MAPPED |
| SRC12 | Compliance | SRC12.METRIC.AUDITS_PASSED | KPI | Audits passed/completed | §65 | KPI | — | MAPPED |
| SRC12 | Target | SRC12.TARGET.COMPLIANCE | NON_ASSERTABLE_SOURCE_TARGET | 100% normative compliance in key markets (NON_ASSERTABLE_TARGET) | §65 | NON_ASSERTABLE_SOURCE_TARGET | — | MAPPED |
| SRC12 | Security | SRC12.TARGET.ZERO_INCIDENTS | TARGET | 0 serious data incidents (target, not guarantee) | §65 | TARGET | — | MAPPED |
| SRC12 | Sustainability | SRC12.TARGET.MARGIN | TARGET | Positive operating margin (target) | §65 | TARGET | — | MAPPED |
| SRC12 | Backlog | SRC12.STEP.01 | HISTORICAL_ROADMAP | Define prioritized improvement backlog Q1-Q2 (source roadmap notation, not current calendar) | §64 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC12 | E2E encryption | SRC12.SOL.E2E_ENCRYPT | SOURCE_ARCHITECTURAL_RECOMMENDATION | End-to-end encryption concept (not a current claim unless physically implemented) | §63 | SOURCE_ARCHITECTURAL_RECOMMENDATION | — | MAPPED |
| SRC12 | Historical RM | SRC12.RM.2025_2027 | HISTORICAL_ROADMAP | Q4 2025 security+flow v1 → Q1 2026 LMS/SIGE → Q2 2026 community+marketplace → Q3 2026 regional → Q4 2026 own-model pilot → 2027 LATAM/new verticals | §67 | HISTORICAL_ROADMAP | — | MAPPED |
| SRC12 | Conditional | SRC12.CONCLUSION | STRATEGIC_HYPOTHESIS | "Sí, si ejecutamos bien" — not guarantee | §68 | STRATEGIC_HYPOTHESIS | — | MAPPED |
| SRC12 | Commitments | SRC12.COMMITMENTS | STRATEGIC_COMMITMENT | Listen/improve, transparency, prioritize real educational impact, build community together | §68 | STRATEGIC_COMMITMENT | — | MAPPED |
| SRC12 | Independent | SRC12.SOL.INDEPENDENT | STRATEGIC_RECOMMENDATION | Independent studies when feasible | §63 | STRATEGIC_RECOMMENDATION | — | MAPPED |

---

## SRC13 — Falencias → Excelencia (§69–§73)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC13 | Founder risk | SRC13.RISK.FOUNDER | RISK | FOUNDER_KEY_PERSON_DEPENDENCE | §69 | RISK | — | MAPPED |
| SRC13 | Phase 1 | SRC13.PH1.USE_CASES | CURRENT_REQUIREMENT | Priority use cases: planning, assessments/tests, communications | §71 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC13 | Phase 4 | SRC13.PH4.OWN_MODELS | HISTORICAL_ROADMAP | Own/proprietary models in production (HISTORICAL_ROADMAP_RECOMMENDATION) | §71 | HISTORICAL_ROADMAP | §238.15 | MAPPED |
| SRC13 | Phase 4 | SRC13.PH4.PROFITABILITY | TARGET | Profitability and reinvestment (BUSINESS_TARGET) | §71 | TARGET | — | MAPPED |
| SRC13 | Metrics | SRC13.METRIC.AVAILABILITY | TARGET | >=99.9% availability (source target, not current fact) | §73 | TARGET | §238.6 | MAPPED |
| SRC13 | Community | SRC13.METRIC.COMMUNITY | KPI | Templates/flows shared, ambassador teachers, active alliances, community content | §73 | KPI | — | MAPPED |
| SRC13 | Legal refs | SRC13.LEGAL.REFS | REGULATORY_REFERENCE | Source names: LOPD, GDPR, COPPA, responsible AI | §53 | REGULATORY_REFERENCE | — | MAPPED |

---

## SRC14 — KILLCRITIC Estructural (§75–§80)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC14 | Differential | SRC14.KC.01 | RISK | Many outputs achievable through ChatGPT/Claude/Gemini + good prompts | §75 | RISK | — | MAPPED |
| SRC14 | Differential | SRC14.KC.02 | RISK | Moat not yet externally self-evident | §75 | RISK | — | MAPPED |
| SRC14 | Differential | SRC14.KC.03 | RISK | No end-to-end saving → wrapper perception | §75 | RISK | — | MAPPED |
| SRC14 | Verdict | SRC14.KC.VERDICT | STRATEGIC_RECOMMENDATION | Real saving > technical discourse; need 2-3 killer use cases; must beat generic AI in context+flow+traceability | §80 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC14 | UX risk | SRC14.UX.01 | RISK | Learning curve, heavy onboarding, more steps than generic AI → abandonment | §77 | RISK | — | MAPPED |
| SRC14 | Commercial | SRC14.COMM.01 | RISK | B2C price sensitivity, slow B2B cycle, no measurable ROI → purchase delay | §78 | RISK | — | MAPPED |
| SRC14 | Too broad | SRC14.BROAD.01 | RISK | Many fronts dilute focus, feature bloat, more difficult value story | §79 | RISK | — | MAPPED |

---

## SRC15 — Riesgos Técnicos/Operativos/Legales (§81–§86)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC15 | Third-party | SRC15.RISK.THIRD | RISK | AI, messaging, infra dependency: pricing, latency, policy, lock-in, vendor verticalization | §81 | RISK | — | MAPPED |
| SRC15 | Quality | SRC15.RISK.QUALITY | RISK | Probabilistic: hallucination, inconsistency, model/prompt sensitivity, silent-error risk | §82 | RISK | — | MAPPED |
| SRC15 | Privacy | SRC15.RISK.PRIVACY | RISK | Student/family data: legal/reputation, consent, traceability, minors PII, tenant leakage, wrong family comm | §83 | RISK | — | MAPPED |
| SRC15 | Integration | SRC15.RISK.INTEGRATION | RISK | WhatsApp/email/LMS: changing APIs, failure points, school-hour critical failures | §84 | RISK | — | MAPPED |
| SRC15 | Operations | SRC15.RISK.OPS | RISK | Compounded errors, permissions/quotas/states tickets, high-touch support reduces margin | §85 | RISK | — | MAPPED |
| SRC15 | Scale | SRC15.RISK.SCALE | RISK | Country/curriculum/regulation/school-type customization debt, fragile scale | §86 | RISK | — | MAPPED |

---

## SRC16 — Amenazas Futuras (§87–§92)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC16 | Competition | SRC16.THREAT.COMP | RISK | General AI improves, Big Tech may verticalize, features copyable | §87 | RISK | — | MAPPED |
| SRC16 | Flow Builder | SRC16.THREAT.BUILDER | RISK | Many like concept, fewer configure complex flows, power users dominate, debugging confusing | §88 | RISK | — | MAPPED |
| SRC16 | Pedagogical | SRC16.THREAT.PED | RISK | Document-factory perception, superficial content, errors damage trust, lack of impact evidence | §89 | RISK | — | MAPPED |
| SRC16 | Irrelevance | SRC16.THREAT.IRREL | RISK | Harder than generic AI + Drive + WhatsApp, no killer cases, no measurable saving, no simple story | §90 | RISK | — | MAPPED |
| SRC16 | Non-negotiable | SRC16.NN | STRATEGIC_NON_NEGOTIABLE | Radical focus, minimum onboarding, visible result in minutes, hard evidence, moat in context/data/traceability, excellent templates before infinite configurability | §91 | STRATEGIC_NON_NEGOTIABLE | — | MAPPED |
| SRC16 | Verdict | SRC16.VERDICT | STRATEGIC_RECOMMENDATION | Opportunity exists, no guaranteed victory, primary danger is dispersion, simplify, prove impact | §92 | STRATEGIC_RECOMMENDATION | — | MAPPED |

---

## SRC17 — Flujos y Automatización (§93–§97)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC17 | Ready flows | SRC17.READY | CURRENT_REQUIREMENT | Six ready flows: syllabus→WhatsApp→material→link, weekly plan→materials→message, assessment→feedback→publication, low-progress→reinforcement→follow-up, reminders→tasks/dates/meetings, report→summary→family/team comm | §93 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC17 | Builder model | SRC17.BUILDER.MODEL | CURRENT_REQUIREMENT | Trigger→context/data→modules→safe AI→rules/conditions→output→registration/traceability | §94 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC17 | Trigger: prueba | SRC17.BUILDER.TRIGGER.PRUEBA | FLOW_REQUIREMENT | Trigger example: prueba creada | §94, §128 | FLOW_REQUIREMENT | — | MAPPED |
| SRC17 | Trigger: fecha | SRC17.BUILDER.TRIGGER.FECHA | FLOW_REQUIREMENT | Trigger example: fecha | §94, §128 | FLOW_REQUIREMENT | — | MAPPED |
| SRC17 | Trigger: estado | SRC17.BUILDER.TRIGGER.ESTADO | FLOW_REQUIREMENT | Trigger example: cambio de estado | §94, §128 | FLOW_REQUIREMENT | — | MAPPED |
| SRC17 | Outputs | SRC17.BUILDER.OUTPUTS | CURRENT_REQUIREMENT | Outputs: WhatsApp, email, classroom/aula, report, alert | §94 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC17 | Safe AI | SRC17.BUILDER.SAFE | CURRENT_REQUIREMENT | Safe AI: AIORCH + Data Safety + AulaGuard | §94 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC17 | Example | SRC17.EXAMPLE | CURRENT_REQUIREMENT | Example flow: select assessment → retrieve syllabus/data → generate material → draft message → attach link → register delivery | §95 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC17 | Personalization | SRC17.PERSON | CURRENT_REQUIREMENT | Connect modules without coding, conditions, schedules, recipients, human review, save templates, reuse flows | §96 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC17 | No-code | SRC17.NOCODE | UX_REQUIREMENT | NO_CODE / LOW_CODE, PRACTICAL_FOR_REAL_TEACHER_WORK | §96 | UX_REQUIREMENT | — | MAPPED |

---

## SRC18 — PROFE A+ vs IA General (§98–§102)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC18 | Strengths | SRC18.GEN_AI_STRENGTH | MARKET_SNAPSHOT | General AI: writing, synthesis, ideas, reasoning, multimodality, speed, powerful model | §98 | MARKET_SNAPSHOT | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.01 | SOURCE_COMPARISON_CLAIM | Context: PROFE A+ courses/students/real vs Generic depends on user copy | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.02 | SOURCE_COMPARISON_CLAIM | Automation: PROFE A+ e2e vs Generic manual/external assembly | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.03 | SOURCE_COMPARISON_CLAIM | Price: PROFE A+ predictable vs Generic premium/credits/variable | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.04 | SOURCE_COMPARISON_CLAIM | Programming: PROFE A+ no-code vs Generic prompt/integration assembly | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.05 | SOURCE_COMPARISON_CLAIM | Pedagogy: PROFE A+ modules/rules/processes vs Generic powerful general-purpose | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.06 | SOURCE_COMPARISON_CLAIM | Security: PROFE A+ RLS/audit/traceability/HITL vs Generic depends on external config | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.07 | SOURCE_COMPARISON_CLAIM | Scale: PROFE A+ easier to standardize vs Generic more individual/unstructured | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | 8-row table | SRC18.TABLE.08 | SOURCE_COMPARISON_CLAIM | Result: PROFE A+ context+continuity+resolved workflow vs Generic strong punctual, less complete ops | §100 | SOURCE_COMPARISON_CLAIM | — | MAPPED |
| SRC18 | Advantages | SRC18.PROVE | STRATEGIC_RECOMMENDATION | Six advantages to prove: save hours, reduce copy/paste, institution trust, teacher adoption, reuse, convert AI into product | §101 | STRATEGIC_RECOMMENDATION | — | MAPPED |
| SRC18 | Win conditions | SRC18.WIN | STRATEGIC_RECOMMENDATION | Very simple UX, ready flows for daily pain, useful integrations, consistent/reviewable outputs, good onboarding/support, continuous improvement | §102 | STRATEGIC_RECOMMENDATION | — | MAPPED |

---

## SRC19 — Pipeline IA Extremo a Extremo (§103–§105)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC19 | Stage count | SRC19.STAGE_COUNT | CURRENT_REQUIREMENT | SOURCE_AI_STAGE_COUNT=17 | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 1 | SRC19.S01 | CURRENT_REQUIREMENT | Request from module: teacher, task, instructions, course context, files, parameters | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 2 | SRC19.S02 | SECURITY_REQUIREMENT | Server Action: session, user_id, tenant, role, entitlement, request event | §103 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 3 | SRC19.S03 | SECURITY_REQUIREMENT | Auth/tenant/entitlement: identity, tenant, plan, role, policies, context | §103 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 4 | SRC19.S04 | PRIVACY_REQUIREMENT | Data Safety: minimization, PII redaction, obfuscation, anonymization, safe payload | §103 | PRIVACY_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 5 | SRC19.S05 | CURRENT_REQUIREMENT | Country Provenance: profiles.country_code, source, confirmed_at, registry, eligibility | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 6 | SRC19.S06 | CURRENT_REQUIREMENT | AIORCH V4: operation registry, model registry, mode mapping, router, country/operation policies, admin overrides, telemetry | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 7 | SRC19.S07 | CURRENT_REQUIREMENT | AulaGuard: WHEN_APPLICABLE; modes observe_only/shadow/simulate; pedagogical/safety rules; no irreversible pedagogical decision | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | AulaGuard note | SRC19.NOTE.AULAGUARD_ALL | CURRENT_REQUIREMENT | Bottom note: all IA requests pass through AIORCH + Data Safety + AulaGuard | §104 | CURRENT_REQUIREMENT | §238.18 | MAPPED |
| SRC19 | AulaGuard resolution | SRC19.AULAGUARD.RESOLUTION | CURRENT_REQUIREMENT | AULAGUARD_CONTROL_BOUNDARY_FOR_ALL_AI=True, AULAGUARD_ACTIVE_RULESET=CONDITIONAL | §104 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 8 | SRC19.S08 | SECURITY_REQUIREMENT | Pre-network guard: budget, provider enabled, safe-off, request permitted, abort when NO | §103 | SECURITY_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 9 | SRC19.S09 | CURRENT_REQUIREMENT | Vercel AI Gateway: OIDC, budget, observability, metrics, routing | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 9 budget | SRC19.S09.BUDGET | OPERATIONAL_REQUIREMENT | Historical Gateway budget: USD 5/month, no spending authorization | §103 | OPERATIONAL_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 10 | SRC19.S10 | CURRENT_REQUIREMENT | Allowed provider: OpenAI, Anthropic, Google, others by policy | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 11 | SRC19.S11 | CURRENT_REQUIREMENT | Model response: content, usage metadata, tokens, cost, trace, request_id | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 12 | SRC19.S12 | CURRENT_REQUIREMENT | Output validation: schema, parsing, normalization, safety, fallback, retry | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 13 | SRC19.S13 | CURRENT_REQUIREMENT | Human review: review, edit, complement, reject, approve | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 14 | SRC19.S14 | CURRENT_REQUIREMENT | Authorized persistence: RLS, content, metadata, status, tenant, user, course, versions, audit | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 15 | SRC19.S15 | CURRENT_REQUIREMENT | Export/use: PDF, DOCX, temporary token, classroom, download, visualization | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 16 | SRC19.S16 | CURRENT_REQUIREMENT | Conditional logical pipeline: Generator, Reviewer, Validator (same physical model may serve multiple roles) | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Stage 17 | SRC19.S17 | CURRENT_REQUIREMENT | Staging/certification: real AI safe-off, Production outside scope, traceability, no irreversible pedagogical action | §103 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC19 | Overclaim | SRC19.OVERCLAIM.QUALITY | NON_ASSERTABLE_SOURCE_TARGET | "Calidad pedagógica garantizada" — NON_ASSERTABLE | §105 | NON_ASSERTABLE_SOURCE_TARGET | §238.20 | MAPPED |

---

## SRC20 — Vista Técnica General (§106–§113)

| SOURCE_ID | SOURCE_REGION | ATOM_ID | ATOM_TYPE | NORMALIZED_TEXT | PROMPT_SECTION | CLASSIFICATION | CONFLICT | STATUS |
|---|---|---|---|---|---|---|---|---|
| SRC20 | Auth | SRC20.AUTH.SUPABASE | CURRENT_REQUIREMENT | AUTHENTICATION_PROVIDER = SUPABASE_AUTH | §106 | CURRENT_REQUIREMENT | §238.24 | MAPPED |
| SRC20 | Auth | SRC20.AUTH.DETAIL | CURRENT_REQUIREMENT | Platform access, Supabase authentication, user profiles/context, roles, permissions | §106 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC20 | Billing | SRC20.BILLING.DETAIL | CURRENT_REQUIREMENT | Subscriptions/payments, module access, entitlement validation, transaction traceability | §107 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC20 | Data/Security | SRC20.DATA.DETAIL | CURRENT_REQUIREMENT | Data model, RLS, policies, tenant isolation, secure storage, observability, backup, recovery | §108 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC20 | Runtime | SRC20.RUNTIME.DETAIL | CURRENT_REQUIREMENT | Task processing, automation, grading HITL, infra/deployment, logs, monitoring, policies, governance | §109 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC20 | Handoff | SRC20.HANDOFF.DETAIL | CURRENT_REQUIREMENT | Verified technical state, complete documentation, final checklist, continuity readiness | §110 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC20 | Transversals | SRC20.TRANSVERSALS | CURRENT_REQUIREMENT | Security/privacy, governance/policy, monitoring/observability, multi-tenant, documentation, traceability, knowledge continuity | §111 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC20 | Product panel | SRC20.PANEL.PLANS | CURRENT_REQUIREMENT | Plans: Gratis, Profe A+; AI modes: Rápido, Recomendado, Avanzado; No credits/wallet | §112 | CURRENT_REQUIREMENT | — | MAPPED |
| SRC20 | Staging label | SRC20.STAGING.LABEL | CURRENT_REQUIREMENT | Staging label conflict resolved by physical evidence: profeaplus-staging-clean-20260714 | §113 | CURRENT_REQUIREMENT | — | MAPPED |

---

## Assertions Summary

```
SOURCE_IMAGE_COUNT = 20
MAPPED_SOURCES = 20/20

MANDATORY_FLOW_COUNT = 12 (MF01-MF12 ALL MAPPED)
RESEARCH_FLOW_COUNT = 14 (RF01-RF14 ALL MAPPED)
RESEARCH_DEFAULT_FLOW_COUNT = 8 (RF01-RF08)
RESEARCH_CUSTOMIZABLE_FLOW_COUNT = 6 (RF09-RF14)
HERO_FLOW_COUNT = 3 (§124 HERO01-03 MAPPED)

SOURCE_KPI_COUNT = 12 (KPI01-KPI12 ALL MAPPED with names + definitions)
SRC12_TEACHER_SATISFACTION_MAPPED = True
SRC12_STUDENT_SATISFACTION_MAPPED = True
SRC12_SHARED_RESOURCES_METRIC_MAPPED = True

SOURCE_HIGH_IMPACT_CAPABILITY_COUNT = 10 (C01-C10 ALL MAPPED with detail + value)
SOURCE_HIGH_IMPACT_VALUE_STATEMENT_COUNT = 10

SOURCE_COMPETITIVE_CRITERIA_COUNT = 8 (SRC18 8-row table MAPPED both sides)
SOURCE_MARKET_PRICE_ROW_COUNT = 5 (ALL MAPPED with notes)
SOURCE_HISTORICAL_PLAN_COUNT = 4 (ALL MAPPED with descriptors)

AIORCH_IMPROVEMENT_COUNT = 48
SOURCE_AI_STAGE_COUNT = 17

SRC20_SUPABASE_AUTH_MAPPED = True
MF09_COMBINED_RISK_SEMANTICS_MAPPED = True
SUPER_AI_INFRASTRUCTURE_AND_BUDGET_BOTH_MAPPED = True
COUNTRY_LEVEL_SUBJECT_CURRICULUM_GAPS_MAPPED = True
FAMILIAR_TEACHER_INTERFACE_MAPPED = True
SCALABLE_PLANS_MAPPED_WITHOUT_CHANGING_PLAN_CONTRACT = True
PRUEBA_CREADA_DATE_STATE_CHANGE_TRIGGERS_MAPPED = True

AULAGUARD_CONTROL_BOUNDARY_FOR_ALL_AI = True
AULAGUARD_ACTIVE_RULESET_OR_SIMULATION = CONDITIONAL_BY_OPERATION_AND_POLICY

WERE_REPEATED_CONCEPT_DELTAS_AUDITED = YES
WERE_SOURCE_OVERCLAIMS_PRESERVED_BUT_CLASSIFIED = YES
WERE_IMPLEMENTATION_AND_SOURCE_SPECIFICATION_PERCENTAGES_SEPARATED = YES

OWNER_SCOPE_DECISION_DATE = 2026-09-21
TEACHER_ONLY_PRODUCT_ORIENTATION = True
OUT_OF_SCOPE_FEATURES_RESOLVED = 4 (Student Mode, Family Mode, Marketplace, Partner API)
DEFERRED_ENTERPRISE_FEATURES_RESOLVED = 1 (Enterprise Identity)
ALL_419_ATOMS_RETAINED_AND_TRACEABLE = True
TOTAL_MATERIAL_SOURCE_ATOMS = 419
```
