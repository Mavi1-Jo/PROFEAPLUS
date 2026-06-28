# PROMPT 18.8E — Data Safety Check local en Reforzamiento

## 1. Objetivo
Implementar un sistema de seguridad "Data Safety Check" 100% local (sin uso de IA externa ni LLMs en la nube) que evalúe y limpie los textos libres ingresados por los profesores en el módulo de Reforzamiento (específicamente `evidenceContext`) antes de que este input se consuma en el SDK de Gemini.

## 2. Alcance
- Creación de un validador con expresiones regulares y heurísticas de *keywords* (`data-safety-check.ts`).
- Integración *early-return* en la Server Action `generateReinforcementSuggestion`.
- Prevención de uso de *AI credits* si la sugerencia va a ser bloqueada por datos ilegales o riesgosos.

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/lib/ai-safety/data-safety-check.ts` | Lógica pura para escanear `evidenceContext`, devolver niveles de riesgo (verde, amarillo, rojo), sanitizar strings y levantar un flag de bloqueo. |
| `src/lib/ai-safety/data-safety-check.test.ts` | Colección de casos de prueba exhaustivos con datos ficticios (RUTs, teléfonos, diagnósticos) para asegurar que el check nunca pase un caso rojo. |
| `docs/PROMPT_18_8E_REINFORCEMENT_DATA_SAFETY_CHECK_REPORT.md` | Este informe. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/app/actions/reinforcement.ts` | Modificada para llamar `prepareReinforcementEvidenceForAi` como primera barrera (pre-BD y pre-legal) e interrumpir la generación si arroja `shouldBlock`. |
| `docs/CURRENT_PROJECT_STATUS.md` | Se agregó este hito a la lista oficial. |

## 5. Riesgo cerrado
| Riesgo | Estado |
|---|---|
| `evidenceContext` crudo hacia Gemini | Cerrado. Todo texto pasa por el safety check. |
| RUT/correo/teléfono en texto libre | Cerrado (Se reemplazan por strings *"[Dato omitido]"* u obliga bloqueo, evitando su filtración). |
| Diagnóstico/salud en texto libre | Cerrado (Bloqueo preventivo de la UI completa). |
| Familia/judicial en texto libre | Cerrado (Bloqueo ante keywords judiciales/violencia, sanitización ante "apoderado"). |
| Ranking/riesgo/conducta | Cerrado (Bloqueado). |
| Repitencia/promoción/sanción | Cerrado (Bloqueado). |

## 6. Reglas locales implementadas
El safety check se basó en los siguientes niveles:

| Nivel | Acción |
|---|---|
| **Green** | Pasa el texto tal cual, recortándolo a 2000 caracteres máximo y limpiando espacios. |
| **Yellow** | El string contenía nombres ("El alumno Juan Pérez") u otra info no perjudicial, por ende se retorna un `sanitizedText` limpio ("El estudiante") que pasa a Gemini. |
| **Red** | Se detectaron patologías médicas, TDAH, expedientes judiciales, o números de contacto directos; activa la bandera `shouldBlock`. |

## 7. Sanitización/minimización
El módulo minimiza usando:
- Regex de RUTs chilenos estandarizados.
- Regex de Correo Electrónico.
- Regex de Números de Teléfono chilenos (+569).
- Reemplazo heurístico de introducciones sensibles (ej. `el estudiante [Nombre]`).

## 8. Integración en Reforzamiento
La integración fue colocada estratégicamente en la línea más temprana de `generateReinforcementSuggestion`. De este modo:
1. El docente no gasta saldo si introduce datos prohibidos.
2. No se ejecutan 3 queries pesadas a la base de datos si ya se sabe que la consulta fallará.

## 9. Mensaje docente
Texto final usado para avisar al docente:
> *"Detectamos información sensible en el texto libre. Para proteger al estudiante, elimina nombres, diagnósticos, datos familiares o información privada y vuelve a intentarlo."*

## 10. Datos que ya no viajan crudos a IA
| Tipo de dato | Tratamiento |
|---|---|
| "Juan" | Eliminado por el firewall si es nombre propio, sanitizado en texto libre si es detectado por regex. |
| "Ansiedad/TDAH" | Dispara excepción, NADA llega a la IA. |

## 11. Limitaciones
- **Falsos positivos:** Términos como "pie" (por Programa de Integración Escolar) podrían saltar si se ingresan como "comió un pie", pero se aislaron lo mejor posible en regex heurísticas. "Ansiedad" podría bloquear una consulta legítima en un ramo de Psicología, pero dado que Profe A+ aborda pedagogía K-12, es una barrera de riesgo asumible.
- **Qué módulos siguen sin Data Safety Check:** Todos excepto Reforzamiento. El banco de preguntas, recursos, etc. siguen operando en el flujo legacy.

## 12. Validaciones
El set de test arroja `All tests passed!` sin alertas y Next.js compila el módulo de TypeScript con `0 errores`.

## 13. Próximo paso recomendado
Dado que en 18.8E hemos completado la protección en *backend* para la privacidad, es momento del **PROMPT 18.9 — Semáforo UI de Seguridad**. Este paso construirá el componente que reflejará la protección de los datos en tiempo real al docente, ayudándolo a entender que Profe A+ maneja alias antes de que presione "Generar".
