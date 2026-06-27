# PROMPT 18.8A — Auditoría Student Identity Firewall + AI Safety

## 1. Objetivo
Realizar una auditoría exhaustiva y diseñar la arquitectura para la capa "Student Identity Firewall + AI Safe Payload + Data Safety Layer" de Profe A+, garantizando la protección de datos de los estudiantes sin modificar código funcional en esta fase.

## 2. Alcance
Se auditaron todos los módulos (`src/app/actions`, `src/app/app`, `src/components`, `src/lib`) para identificar el uso de datos de estudiantes, la comunicación con la IA (Gemini/AI credits), la gestión de documentos institucionales y el estado actual de las guardias legales (`server-legal-guard`). Todo sin afectar el entorno productivo ni el branch actual (`release/pilot-candidate-18-7`).

## 3. Estado inicial
- Rama: `release/pilot-candidate-18-7`
- Último commit: `ca4eb803a5da3f74bc11be8a270484f9aae4f6ef` o posterior
- Working tree: Limpio.
- Guardias legales actuales operan a nivel general para todo el usuario, pero la IA aún no distingue alias o identidades en sus prompts.

## 4. Inventario de módulos
| Módulo | Usa IA | Usa estudiantes | Usa documentos | Riesgo | Requiere intervención |
|---|---|---|---|---|---|
| Dashboard | No | Sí | No | Bajo | No |
| Planificación mensual | Sí | Sí | Sí | Amarillo | Sí |
| Preparación de pruebas | Sí | No | No | Verde | No |
| Evaluaciones | No | Sí | No | Amarillo | No (sin IA) |
| Reportes | Sí | Sí | No | Rojo | Sí |
| Documentos institucionales | Sí | No | Sí | Amarillo | Sí |
| Banco de preguntas | Sí | No | No | Verde | No |
| Mensajes/comunicaciones | Sí | Sí | No | Rojo | Sí |
| Recursos/materiales | Sí | No | No | Verde | No |
| Reforzamiento | Sí | Sí | No | Rojo | Sí |
| Weekly summary | Sí | Sí | No | Amarillo | Sí |
| Students | No | Sí | No | Rojo | Sí (Data guard futuro) |
| Admin | No | No | No | Bajo | No |
| Billing | No | No | No | Bajo | No |

## 5. Puntos de IA
| Archivo/acción | Datos enviados | Riesgo | Requiere AI Safe Payload |
|---|---|---|---|
| `monthly-planning.ts` | Objetivos, temas, contexto curso | Amarillo | Sí |
| `report.ts` | Datos académicos y de comportamiento de alumno | Rojo | Sí |
| `messages.ts` | Destinatario y detalles de comunicación por alumno | Rojo | Sí |
| `reinforcement.ts` | Historial de notas y dificultades del alumno | Rojo | Sí |
| `weekly-summary.ts` | Resumen de asistencia y alertas por curso/alumno | Amarillo | Sí |
| `institutional-documents.ts`| Textos de reglamento/PIE (posibles nombres/casos) | Rojo | Sí |
| `test-prep.ts`, `question-bank.ts` | Contenidos genéricos (matemáticas, lenguaje) | Verde | No |

## 6. Puntos de estudiantes
| Archivo/acción | Identidad real | Se envía a IA | Requiere Identity Firewall |
|---|---|---|---|
| `report.ts` | Sí (nombres, cursos, notas) | Sí (al redactar) | Sí |
| `messages.ts` | Sí (nombres, apoderados) | Sí (al redactar) | Sí |
| `reinforcement.ts`| Sí (nombres, rendimiento)| Sí (al evaluar) | Sí |
| `monthly-planning.ts`| Sí (contexto del curso) | Parcialmente | Sí |

## 7. Puntos de documentos
| Archivo/acción | Tipo documento | Riesgo | Requiere Data Safety Check |
|---|---|---|---|
| `institutional-documents.ts` | Reglamentos, PIE, manuales | Alto (Rojo) | Sí |
| `monthly-planning.ts` | Planificación anual/mensual | Bajo (Verde) | Opcional |

## 8. Legal guard actual vs AI safety faltante
| Acción | Tiene legal guard | ¿También necesita AI Safety? | Motivo |
| ------ | ----------------- | ---------------------------- | ------ |
| Acciones IA y Alumnos | Sí (`requireCurrentLegalAcceptance`) | Sí | El guard legal valida el contrato y políticas globalmente, pero no anonimiza el *payload* ni previene inyecciones de datos sensibles (PIE/salud) que el docente puede tipear o enviar accidentalmente. |

## 9. Modelo de datos de estudiantes
| Elemento                | Existe | Archivo |
| ----------------------- | ------ | ------- |
| student_id interno      | Sí     | Tablas / types base |
| nombre visible          | Sí     | `full_name`, `first_name` |
| curso asociado          | Sí     | `course_id` |
| alias de estudiante     | No     | - |
| código interno          | No     | - |
| metadata sensible       | Sí     | Observaciones, reportes |

*Recomendación para alias*: **Alias calculado en runtime** (`student_id` + `course_id` hash/secuencia simple) en memoria. No alterar base de datos inicialmente.

## 10. Propuesta Student Identity Firewall
1. **Profesor Ve**: `Juan Pérez (4° Básico)` en todas las listas.
2. **Generación**: Profe A+ enmascara usando una función temporal (e.g., `Estudiante 4B-001`).
3. **Envío IA**: La IA solo recibe `Estudiante 4B-001`.
4. **Traducción Retorno**: El sistema detecta `Estudiante 4B-001` en el output y lo re-traduce a `Juan Pérez` antes de mostrar en UI o PDF.
5. **UI Segura**: Badge temporal en UI *"Generando de forma anónima"*. No rompe DB, ni requiere tablas extra.

## 11. Propuesta AI Safe Payload
### Puede contener:
- Alias seguro (`Estudiante 4B-001`)
- Nivel/Curso general (`4° Básico`)
- Observaciones pedagógicas (`dificultad en comprensión inferencial`)

### No debe contener:
- Nombre, RUT, correo, teléfono, apoderado, salud clínica, dictámenes judiciales o clasificaciones denigrantes.

### Estructura base (futura):
```typescript
type AiSafeStudentContext = {
  safeStudentAlias: string
  gradeLevel?: string
  subject?: string
  observedLearningNeed?: string
  pedagogicalGoal?: string
  supportType?: string
  safetyInstructions: string[]
}
```

## 12. Propuesta Data Safety Check
Se propone una capa previa de escaneo (RegEx y heurística simple local) sobre inputs manuales.
- **Identificador directo** (Ej: RUT `[0-9]{7,8}-[0-9kK]`) → **Reemplazar/ocultar** (`[RUT OCULTO]`)
- **Términos rojos** (Ej: "TEA", "TDAH", "repitencia", "psicólogo") → **Bloquear/Advertir** requiriendo confirmación.
- **Dato académico común** (Ej: "nota 4.5") → **Permitir**.

## 13. UX docente no agobiante
- **Zero-config**: El modo seguro opera por debajo sin pedir clicks extras para anonimizar.
- **Notificaciones amistosas**: *“Profe A+ está enviando este caso a la IA usando un nombre en clave para proteger la privacidad de tu estudiante.”*
- **Avisos locales (Semáforo)**: Si escribe un RUT en la evaluación: *“Detectamos posible información personal. Te recomendamos quitar el RUT antes de analizar con IA.”*
- **Evitar parálisis**: Nunca culpar al profesor; siempre ofrecer la alternativa *"Generar versión segura"*.

## 14. Riesgos de romper estructura
| Riesgo técnico | Por qué podría romper | Cómo evitarlo |
|---|---|---|
| Cambiar firmas server actions | Los clientes envían `studentId` directo | Introducir la traducción dentro del action, preservando la firma externa |
| Agregar migraciones | Podría romper tests y tablas base | Primera fase 100% *runtime-only* (solo memoria) |
| Interceptar inputs agresivamente | Empeorar experiencia (falsos positivos) | Iniciar con modo "Advertencia/Sugerencia" (Semáforo) antes de "Bloqueo estricto" |

## 15. Roadmap quirúrgico
| Prompt | Objetivo | Prioridad | Dependencias |
|---|---|---|---|
| 18.8B | Crear capa base Student Identity Firewall runtime-only | Alta | 18.8A |
| 18.8C | Crear AI Safe Payload builder sin integrar masivamente | Alta | 18.8B |
| 18.8D | Integrar en un módulo piloto: reports o reinforcement | Media | 18.8C |
| 18.9 | Semáforo IA liviano y centro de uso seguro | Media | 18.8D |
| 18.10 | Data Safety Check local antes de IA | Media | 18.8B |
| 18.11 | Anonimizador/minimizador automático | Baja | 18.10 |
| 18.12 | Bloqueo de usos rojos con alternativas | Baja | 18.10 |

## 16. Validaciones técnicas
- `npm run lint`: OK (0 errores).
- `npx tsc --noEmit`: OK.
- `npm run build`: OK.

## 17. Seguridad
- `.env.local` y `.env`: No trackeados.
- `supabase/.temp/`: No trackeado.
- Exposición de secrets: Negativo.

## 18. Qué NO se tocó
- Production: SÍ (Intacto)
- Supabase remoto: SÍ (Intacto)
- Migraciones: SÍ (Intactas)
- MercadoPago: SÍ (Intacto)
- RLS / Rate limiter: SÍ (Intacto)
- Gemini/API keys: SÍ (Intacto)
- Estructura de componentes / base de datos: SÍ (Intacta)
- Código funcional: SÍ (Intacto)

## 19. Decisión
- **Estado**: APROBADO
- **Motivo**: La arquitectura fue definida sin afectar el release branch. Tenemos un diagnóstico claro de los módulos y un plan para implementar un Identity Firewall seguro y no intrusivo a través de alias generados en runtime.

## 20. Próximo paso recomendado
Ejecutar el **PROMPT 18.8B** para crear la infraestructura *runtime-only* de traducción de identidad (`src/lib/student-privacy/student-alias.ts`) y sus tests asociados, sin acoplarlo todavía a la UI.
