# PROMPT 18.9 — Semáforo UI de Seguridad / Modo Seguro visible

## 1. Objetivo
Completar el ciclo de protección de datos (iniciado en 18.8B, 18.8C y 18.8E) dotándolo de visibilidad en el front-end. El docente debe saber por qué se le restringe el texto libre, y cómo la plataforma lo está protegiendo en modo activo. Se busca educar mediante "fricción progresiva", evitando largos términos y condiciones cada vez que intenta generar un material.

## 2. Alcance
- Creación de un componente UI de aviso `SafeModeNotice`.
- Integración exclusiva en el formulario de Reforzamiento, cerca del campo `evidenceContext`.
- Sin refactor de bases de datos, ni otros módulos (Weekly Summary, Mensajes, etc. continúan legacy).

## 3. Archivos creados
| Archivo | Propósito |
|---|---|
| `src/components/ai-safety/safe-mode-notice.tsx` | Componente reutilizable y configurable (compact/expanded) basado en `shadcn/ui` y `lucide-react` para alertar amablemente sobre las directivas del Modo Seguro. |
| `docs/PROMPT_18_9_SAFE_MODE_UI_REINFORCEMENT_REPORT.md` | Este informe de integración UI. |

## 4. Archivos modificados
| Archivo | Cambio |
|---|---|
| `src/components/reinforcement/generate-reinforcement-button.tsx` | Se integró el `<SafeModeNotice />` justo antes del campo de "Contexto del estudiante". |
| `docs/CURRENT_PROJECT_STATUS.md` | Actualizado con el hito 18.9. |

## 5. Componentes UI creados
- **`SafeModeNotice`**: Una alerta color azul discreto (`bg-blue-50/50`) que informa "Modo seguro activado".
- **Semáforo Embebido**: Permite expandirse mostrando un mini bloque visual (bolitas verde, amarillo, roja) para guiar al docente sobre qué escribir y qué obviar (RUT, diagnósticos, etc.).

## 6. Ubicación en Reforzamiento
Se ubicó estratégicamente entre los campos generales (Asignatura, Nivel, OA) y el campo abierto de `Contexto del estudiante`. Esto actúa como un rompe-velocidades visual preventivo para que el profesor lea antes de redactar texto libre.

## 7. Copy visible agregado
**Título**: Modo seguro activado
**Mensaje principal**: Profe A+ protege la identidad del estudiante antes de usar IA.
**Mensaje secundario (expandido)**: La IA recibe un alias seguro y contexto pedagógico mínimo. Evita escribir nombres, diagnósticos, RUT, datos familiares o información privada en el texto libre.
**Semáforo**: 
- Verde: actividades, objetivos o dificultades pedagógicas generales.
- Amarillo: observaciones de aprendizaje sin datos sensibles.
- Rojo: nombres, RUT, diagnósticos, datos familiares, salud, sanciones o decisiones finales.

## 8. Cómo evita agobiar al docente
- No requiere que el docente acepte o haga click en checkboxes legales repetitivos.
- No utiliza colores agresivos (rojo o naranja) para el layout general, sino azul (informativo).
- No bloquea la UI, permite que el docente prosiga y solo lo bloquea al presionar "Generar" si el Data Safety Check (backend) encuentra un problema.
- El mensaje de error (ya gestionado desde backend) es didáctico y no punitivo.

## 9. Cómo complementa 18.8B/18.8C/18.8E
Las etapas anteriores levantaron un muro invisible para el profesor (Alias en runtime, Payload Validator y Data Safety Check Regex). El 18.9 vuelve transparente ese muro, explicando sus reglas de oro de forma asimilable, logrando una política real de "Privacy by Design" (que abarca base de datos, backend, prompt engineering y finalmente UI).

## 10. Accesibilidad
- Alto contraste (texto `text-blue-900` sobre `bg-blue-50/50`).
- Semántica HTML basada en `shadcn/ui` y etiquetas de peso visual sin depender únicamente del color para el semáforo (se acompaña de texto descriptivo "Verde:", "Rojo:").

## 11. Qué NO se integró todavía
- El componente `SafeModeNotice` no se ha exportado a Reportes, Mensajes, Weekly Summary, Evaluaciones, Dashboard General ni Documentos Institucionales.

## 12. Validaciones
- Todos los tests (`npm run test` equiv.) pasaron con éxito localmente.
- Linting y TS config sin errores nuevos.

## 13. Seguridad
- 0 exposiciones de ENV vars.
- 0 alteraciones de DB.
- 0 cambios en el rate limiting ni pagos.

## 14. Próximo paso recomendado
Continuar con el **PROMPT 18.10 — Extensión de AI Safety Firewall a Reportes y Mensajes**, replicando y ajustando los módulos `SafeModeNotice`, `AiSafePayload` y `DataSafetyCheck` para los flujos de "Crear Reporte" y "Escribir Mensaje a Apoderado", los cuales estadísticamente cargan más datos sensibles (salud, notas) que un simple reforzamiento.
