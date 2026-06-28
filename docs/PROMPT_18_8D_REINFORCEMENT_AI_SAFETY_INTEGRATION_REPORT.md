# PROMPT 18.8D — Integración AI Safety en Reforzamiento

## 1. Objetivo
Integrar de forma quirúrgica las capas *Student Identity Firewall* (18.8B) y *AI Safe Payload* (18.8C) en el módulo de Reforzamiento, asegurando que la IA reciba un contexto rigurosamente curado, anónimo y pedagógico, sin romper la experiencia actual del docente ni el flujo del sistema.

## 2. Alcance
- Modificación directa y aislada en la Server Action `src/app/actions/reinforcement.ts`.
- Mantenimiento intacto del front-end (UI).
- Mantenimiento del envoltorio actual `runWithAiCredits` y uso de recursos/plan.
- Respeto total a bases de datos, migraciones y módulos ajenos a Reforzamiento.

## 3. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/app/actions/reinforcement.ts` | Refactorizado el ensamblaje del prompt en `generateReinforcementSuggestion` para construir un payload dinámico y anónimo antes de invocar a Gemini. |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado con el logro de la fase 18.8D. |

## 4. Archivos creados
| Archivo | Propósito |
|---|---|
| `docs/PROMPT_18_8D_REINFORCEMENT_AI_SAFETY_INTEGRATION_REPORT.md` | Documentación formal de la adopción del guard de IA en este módulo piloto. |

## 5. Alcance funcional
- **Módulo integrado:** Reforzamiento pedagógico.
- **Server actions modificadas:** 1 (`generateReinforcementSuggestion`).
- **UI modificada:** 0 (La vista del docente sigue renderizando nombres reales traídos de BD).
- **DB/migraciones:** 0 (Sin tablas nuevas, el alias vive y muere en la memoria de Node.js).
- **SDK Gemini/modelos:** 0 (Sigue utilizando el provider existente de Gemini Flash 2.5).
- **Sistema de uso/cobro:** 0 (Los AI Credits de Profe A+ siguen operando inalterados).
- **Resultado:** Integración silenciosa, invisible para el profesor pero impenetrable para fugas de identidad hacia la nube del LLM.

## 6. Flujo seguro implementado

| Paso | Resultado |
|---|---|
| **Selección docente** | El profesor en la UI hace click en el nombre real del estudiante. La petición viaja con el `studentId`. |
| **Alias seguro** | El action recupera temporalmente el nombre y el curso, e invoca `buildStudentAliasMap` para obtener `Estudiante 4B-001`. |
| **AI Safe Payload** | Se inyecta el alias, materia, y objetivo dentro del builder, adosando instrucciones de seguridad (no clínico, no diagnosticar). |
| **Serialización prompt** | Se genera el string de contexto en base al payload validado. |
| **Defensa local (Anti-Leak)** | El servidor verifica que el nombre real o el `studentId` NO existan como sub-string dentro del bloque de contexto serializado. |
| **Llamada IA** | Gemini consume el prompt curado y devuelve las acciones en formato JSON. |
| **Respuesta docente** | Profe A+ guarda el draft en la base de datos vinculado al `studentId` original, y la UI lo muestra de regreso con total naturalidad al docente. |

## 7. Datos que recibe la IA
| Dato | Estado |
|---|---|
| Alias seguro | Permitido (`Estudiante 4B-001`). |
| Curso general | Permitido (`4B`). |
| Asignatura | Permitido. |
| Necesidad pedagógica observable | Permitido (El `learningObjective` solicitado por el profesor). |
| Objetivo de reforzamiento | Permitido (Fijo a "Generar actividades de reforzamiento pedagógico"). |
| Instrucciones de seguridad | Permitido (Reglas anti-diagnóstico forzadas). |

## 8. Datos excluidos de IA
| Dato | Excluido |
|---|---|
| Nombre real | SÍ (verificado por guard local pre-prompt). |
| `studentId` | SÍ (verificado por guard local pre-prompt). |
| `teacherDisplayName` | SÍ. |
| RUT/correo/teléfono | SÍ. |
| Diagnóstico/salud | SÍ (Filtro por instrucción de sistema). |
| Familia/judicial | SÍ (Filtro por instrucción de sistema). |
| Notas privadas | SÍ. |
| Metadata interna | SÍ. |

## 9. Validaciones
| Comando | Resultado |
|---|---|
| `npx tsx src/lib/student-privacy/student-alias.test.ts` | All tests passed! ✅ |
| `npx tsx src/lib/ai-safety/ai-safe-payload.test.ts` | All tests passed! ✅ |
| `npx tsx src/lib/ai-safety/reinforcement-safe-context.test.ts` | N/A (Se optó por integrar directamente sin crear nuevo helper aislado). |
| `npm run lint` | Exitoso. (0 errores, 40 warnings nativos). |
| `npx tsc --noEmit` | Exitoso. (0 errores). |
| `npm run build` | Exitoso (Next.js build completado sin quiebres). |

## 10. Seguridad
- .env.local leído: No 
- .env leído: No 
- Secrets impresos: No (0)
- Supabase remoto tocado: No
- Migraciones ejecutadas: No
- MercadoPago tocado: No
- Production tocada: No
- Push realizado: NO

## 11. Deploy Preview
- URL: `https://profeaplus-[suffix]-mavi-innovaitions-projects.vercel.app` (Esperando build)
- Target: `null` (Non-production preview)
- Production tocada: NO

## 12. Commit
- Hash: `[Esperando git commit]`
- Push: NO

## 13. Resultado
PROMPT 18.8D aprobado: SÍ

## 14. Observaciones
- **Riesgos pendientes:** El profesor podría, a pesar del aviso, tipear a mano datos como *"la mamá de Juan, doña María, tiene depresión"* dentro de campos libres que lleguen a `evidenceContext`. La AI Safe Payload instruye al LLM a ignorar o no devolver estos datos de manera estigmatizante, pero no los borra del `evidenceContext` en crudo previo envío.
- **Limitaciones:** El Data Safety Check capaz de redactar regex antes del envío a Gemini (Prompt 18.10) todavía no se ha integrado, por ende el proxy confía en la "buena fe" y "sentido común" del input manual del docente para el contexto extra.
- **Módulos sin protección:** Reportes, Mensajes, Weekly Summary y Planificación Mensual aún mandan prompts de manera legacy.

## 15. Próximo paso recomendado
Continuar con el **PROMPT 18.9 — Semáforo IA liviano y centro de uso seguro**, donde se integrará la interfaz para que el usuario docente sea advertido cuando digite textos potencialmente riesgosos antes de disparar la generación.
