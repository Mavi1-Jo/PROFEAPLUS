# PROMPT 18.10 — AI Safety en Mensajes

## 1. Objetivo
Extender de manera quirúrgica la infraestructura de Privacidad y AI Safety (Student Identity Firewall, AI Safe Payload, Data Safety Check y SafeMode UI) al módulo de **Mensajes** hacia los apoderados, sin intervenir aún el módulo de Reportes ni romper la lógica actual de negocio.

## 2. Alcance
- **Módulo**: `Mensajes` (`src/app/actions/messages.ts` y sus interfaces).
- **Cobertura**: Todos los flujos de creación (Generación directa, desde Tareas, y desde Alertas).
- **Restricciones**: No se modificaron reportes, evaluaciones ni planificaciones.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-safety/message-safe-context.ts` | Helper para estructurar los datos del alumno y contexto usando el Firewall y el Data Safety Check sin llenar de lógica el `messages.ts`. |
| `src/lib/ai-safety/message-safe-context.test.ts` | Suite de tests para asegurar que no hay leak de nombres o diagnósticos hacia Gemini. |
| `docs/PROMPT_18_10_MESSAGES_AI_SAFETY_REPORT.md` | Este informe de integración. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/app/actions/messages.ts` | Se refactorizaron los 3 métodos de generación (`generateMessage`, `generateMessageFromTask`, `generateMessageFromAlert`) para utilizar `buildMessageAiSafeContext` y omitir los campos sensibles (`student.notes`) de la llamada a la IA. |
| `src/lib/ai-safety/data-safety-check.ts` | Se exportó `prepareMessageFreeTextForAi` para reutilizar el validador con la suite general. |
| `src/components/messages/message-wizard.tsx` | Se inyectó el componente `<SafeModeNotice />` justo sobre el área de entrada libre del docente, orientándole sobre buenas prácticas de redacción segura. |

## 5. Flujo anterior
El docente seleccionaba un estudiante, elegía un tono/motivo, escribía contexto libre, y la Server Action juntaba el Nombre Real, las Notas históricas del alumno (`student.notes`), y el contexto crudo para enviarlo todo directamente a Gemini como contexto.

## 6. Flujo nuevo seguro
1. El docente completa la UI (ahora viendo el **Safe Mode Notice**).
2. La Server Action levanta el ID/Nombre para generar un **Alias en runtime**.
3. El contexto libre del docente pasa por el **Data Safety Check local**. Si es "Red" (ej. incluye diagnósticos, sentencias judiciales), lanza un error amable. Si es verde/amarillo, se sanitiza.
4. Se arma el **AI Safe Payload**, que contiene el Alias, el curso y el contexto sanitizado.
5. Se serializa e incluye en el prompt con validación **Anti-leak**.
6. Gemini redacta un borrador sin haber visto jamás nombres reales ni diagnósticos.

## 7. Datos que el docente sigue viendo
- Nombres reales de estudiantes.
- Títulos de Evaluaciones/Alertas reales.
- El borrador devuelto.

## 8. Datos que recibe la IA
- **Alias Seguro** (Ej: "Estudiante 8A-025").
- **Curso general** (Ej: "8A").
- **Objetivo pedagógico**.
- **Tono solicitado**.
- **Instrucciones de seguridad** severas para no diagnosticar ni culpar.

## 9. Datos excluidos de la IA
- Nombre real del estudiante.
- `studentId` interno (UUID).
- Nombre/Email/Teléfono del apoderado.
- Cualquier texto clasificado como Red (Diagnósticos médicos, disputas familiares sensibles).
- Anotaciones directas de la base de datos (`student.notes` fue removido del feed de la IA).

## 10. Data Safety Check en textos libres
- Se usa `checkFreeTextDataSafety` en modo `general`.
- El error bloqueante arroja: *"Detectamos información sensible en el texto libre. Para proteger al estudiante..."* 
- No hay consumo de IA ni de créditos cuando se bloquea el prompt por seguridad.

## 11. UI Modo Seguro en Mensajes
Se reutilizó `<SafeModeNotice variant="expanded" showTrafficLight={true} />` y se integró encima del `Textarea` del Paso 2 en `MessageWizard`. 

## 12. Cómo se evita confusión docente
- No se crearon Popups intrusivos.
- Se reutiliza la estructura de Tareas y Alertas transparentemente.
- Solo falla la llamada al apretar "Generar" si de verdad escriben información comprometedora, y el error explica cómo resolverlo.

## 13. Qué NO se integró todavía
- **Reportes**
- Weekly Summary
- Planificación Mensual
- Evaluaciones

## 14. Validaciones
- Tests Unitarios de Firewall: ✅
- Tests Unitarios del Helper de Mensajes: ✅
- Linter: ✅ 0 errores.
- Type Check: ✅ OK.
- Build Next.js: ✅ Exitoso.

## 15. Seguridad
- 0 keys impresas en consola.
- 0 persistencia extra en base de datos.
- Prompt final validado internamente para no tener el nombre real.
- Cobro (`runWithAiCredits`) protegido; no ocurre si falla el test de seguridad local.

## 16. Riesgos pendientes
Reportes es la única y gran vulnerabilidad de datos actual, ya que el módulo suele generar textos consolidando notas y observaciones complejas.

## 17. Próximo paso recomendado
Ejecutar el **PROMPT 18.11 — AI Safety en Reportes** para sellar por completo los tres pilares de redacción pedagógica de la plataforma (Reforzamiento, Mensajes, Reportes).
