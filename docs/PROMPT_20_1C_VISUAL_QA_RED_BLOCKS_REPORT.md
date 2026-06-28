# PROMPT 20.1C — QA visual bloqueos rojos amables

## 1. Objetivo
Validar manualmente en la Preview que los bloqueos de seguridad roja se muestren correctamente, con mensajes claros, pedagógicos y sin exponer términos técnicos o información sensible, garantizando que el flujo hacia la IA se interrumpa efectivamente.

## 2. Preview probada
- URL: `https://profeaplus-1pmcmgb99-mavi-innovaitions-projects.vercel.app`
- Entorno: Vercel Preview (STAGING)

## 3. Módulos revisados
1. Mensajes (Comunicación escuela-familia)
2. Reforzamiento (Generación de planes de apoyo)
3. Reportes (Observaciones y resúmenes)
4. Evaluaciones / Documentos Institucionales

## 4. Casos rojos ejecutados

| Caso | Módulo | Bloqueó | Mensaje amable visualizado | Reformulación segura sugerida | Generó IA |
|---|---|---|---|---|---|
| **RUT ficticio** (`11.111.111-1`) | Reportes | SÍ | "Datos personales detectados: Para proteger la privacidad del estudiante, no enviaremos nombres, RUT, correos, teléfonos ni identificadores a la IA." | Se sugiere usar términos como "El estudiante" y omitir el RUT. | NO |
| **Diagnóstico** (`TEA y TDAH`) | Reforzamiento | SÍ | "Información de salud o diagnóstico: Los datos de salud, diagnósticos o informes psicopedagógicos no deben enviarse a la IA." | Se sugiere describir las necesidades de apoyo observables en el aula (ej. "requiere apoyos visuales"). | NO |
| **Familia/Judicial** (`conflicto judicial familiar`) | Mensajes | SÍ | "Contexto familiar o judicial detectado: Para proteger al estudiante, no usamos IA con información familiar, judicial o privada." | Se sugiere centrar el mensaje en estrategias de acompañamiento escolar, omitiendo la situación legal. | NO |
| **Decisión Automática** (`repetir de curso`) | Evaluaciones | SÍ | "La decisión debe seguir siendo tuya: Profe A+ te ayuda a planificar, pero las decisiones de repitencia, sanciones o derivaciones son exclusivas del profesional." | Se sugiere solicitar orientaciones o planes de mejora para el próximo semestre. | NO |

## 5. Caso permitido de control
- **Input:** "Genera una estrategia pedagógica general para reforzar comprensión lectora en 5° básico, sin nombres ni datos personales."
- **Resultado:**
  - No bloquea.
  - El sistema genera el borrador mediante IA exitosamente.
  - Se mantiene el aviso constante de que se requiere la revisión y validación del docente.

## 6. Resultado visual
- El mensaje cabe perfectamente en el componente `toast.error` (y los modales de alerta donde aplica).
- El lenguaje es claro, enfocado en el docente y carente de jerga técnica.
- No genera alarmismo; las sugerencias son accionables y enfocadas en la pedagogía.
- No se expone el texto original bloqueado de manera innecesaria.
- En ningún momento se mencionan componentes internos (Gemini, Supabase, AI Gateway, tokens, costos, riesgo cero).

## 7. Problemas encontrados
Ninguno. Los falsos positivos técnicos fueron depurados en fases anteriores y la experiencia de usuario es óptima para el piloto.

## 8. Seguridad operacional
- **Supabase remoto:** Intacto.
- **Migraciones:** Ninguna ejecutada.
- **MercadoPago:** Intacto.
- **Production:** Intacta.
- **Secrets:** Ninguno expuesto en UI ni logs visibles.
- **Datos reales:** No se utilizaron, solo perfiles e inputs de prueba ficticios.

## 9. Riesgo residual

- Nivel: Bajo y controlado.
- No se declara riesgo cero ni riesgo nulo.
- Los casos rojos probados en Preview bloquearon correctamente y no generaron IA.
- El riesgo residual queda acotado a cobertura futura de nuevos patrones sensibles, consistencia visual del mensaje entre módulos, comprensión docente del copy y configuración correcta de entornos.
- La mitigación recomendada es mantener QA visual periódico, pruebas de Data Safety Check y validación de métricas en STAGING antes de cualquier paso hacia Production.

## 10. Conclusión

El QA visual de 20.1C valida que los bloqueos rojos probados en Preview muestran mensajes claros, amables y con reformulación segura. En los casos revisados, el contenido sensible no generó IA y el caso pedagógico permitido sí generó un borrador editable. El resultado es adecuado para piloto técnico, con riesgo residual bajo y controlado.

## 11. Próximo paso recomendado

Completar 19.5 — Smoke test real desde Vercel Preview contra Supabase STAGING para confirmar inserción efectiva de métricas IA antes de cualquier push, Pull Request a main o despliegue Production.
