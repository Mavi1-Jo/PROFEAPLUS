# PROFEA — Plan de ejecución piloto controlado

**Versión:** v0.1.0-pilot  
**Fecha de creación:** 2026-05-07  
**Estado:** Listo para iniciar

---

## Objetivo del piloto

Validar con docentes reales si PROFEA:

1. **Es comprendido** — los docentes entienden qué problema resuelve y cómo funciona el flujo A→K.
2. **Genera valor percibido** — los docentes ven utilidad concreta en su trabajo diario.
3. **Genera confianza** — los docentes entienden que todo output es borrador revisable y que la IA no reemplaza su criterio.
4. **Tiene fricciones identificables** — los docentes pueden señalar qué les impediría adoptarlo.
5. **Tiene casos de uso concretos** — los docentes pueden articular cómo lo usarían con sus propios cursos.

El piloto NO busca medir impacto académico en estudiantes. Busca medir comprensión y disposición a adoptar el producto.

---

## Alcance

| Ítem | Detalle |
|------|---------|
| Participantes mínimos | 1 docente |
| Participantes objetivo | 3 docentes + 1 perfil UTP |
| Participantes máximo | 5 para esta fase |
| Duración por sesión | 30–45 minutos (demo + feedback) |
| Período total del piloto | 2 a 4 semanas |
| Modalidad | Presencial o videollamada |
| Uso con datos reales | Opcional — el docente decide si crea cursos reales |
| Acceso al sistema | Gratuito durante todo el piloto |

---

## No alcance

Lo siguiente NO forma parte de este piloto:

- No se mide impacto en notas o rendimiento de estudiantes.
- No se realizan integraciones con sistemas externos (libro de clases, plataformas ministeriales).
- No se usa PROFEA con datos masivos de estudiantes sin protocolo de privacidad previo.
- No se promete continuidad de precio gratuito más allá del período de piloto.
- No es un piloto pagado obligatorio.
- No se evalúa el desempeño pedagógico del docente.
- No se hacen comparativas con herramientas de la competencia frente al docente.

---

## Participantes sugeridos

### Perfil ideal para este piloto

| Criterio | Descripción |
|----------|-------------|
| Rol | Docente de aula activo (básica o media) |
| Motivación | Interés en herramientas digitales o en reducir carga administrativa |
| Apertura a IA | No requiere experiencia previa — sí requiere apertura a probar |
| Volumen de trabajo | Con cursos activos y alumnos reales (para que la utilidad sea tangible) |
| Disponibilidad | 30–45 minutos para la sesión inicial |

### Perfiles complementarios deseables

| Perfil | Razón |
|--------|-------|
| Jefe de UTP | Valida utilidad de documentos institucionales |
| Docente sin experiencia en IA | Valida curva de aprendizaje |
| Docente con experiencia en IA | Valida diferenciación vs. ChatGPT u otras herramientas |

### Cómo invitar

1. Presentación directa (guion en `docs/PILOT_DEMO_SCRIPT.md`).
2. Correo o mensaje de WhatsApp con link a demo sin registro: `https://profeaplus.vercel.app/app/demo-piloto`.
3. Landing pública: `https://profeaplus.vercel.app/conoce-profea` → mailto `contacto@profea.cl`.

---

## Duración sugerida del piloto

| Fase | Duración | Qué ocurre |
|------|----------|------------|
| Demo inicial | 30–45 min | Presentación guiada + formulario de feedback |
| Exploración libre (opcional) | 1–2 semanas | El docente accede con su propia cuenta y prueba módulos |
| Sesión de cierre (opcional) | 15–20 min | Preguntas abiertas + feedback de uso real |
| Análisis y priorización | 2–3 días | Procesar respuestas, actualizar plan de mejoras |

---

## Flujo de ejecución

```
1. Identificar participante → 2. Presentar demo (guion PILOT_DEMO_SCRIPT.md)
         ↓
3. Recoger feedback (formulario PILOT_FEEDBACK_FORM.md)
         ↓
4. Registrar observaciones (checklist PILOT_OBSERVATION_CHECKLIST.md)
         ↓
5. Enviar acceso si hay interés → 6. Exploración libre 1–2 semanas
         ↓
7. Sesión de cierre (opcional) → 8. Análisis de resultados
         ↓
9. Actualizar plan de mejoras → PROMPT 16
```

---

## Métricas de éxito

### Métricas cualitativas

| Métrica | Criterio de éxito |
|---------|------------------|
| Comprensión del producto | El participante puede explicar qué hace PROFEA en 1–2 frases correctas |
| Caso de uso concreto | Al menos 3 de 5 participantes identifican un módulo que usarían con su curso real |
| Confianza en IA | Al menos 3 de 5 participantes entienden que el docente siempre revisa el borrador |
| Fricciones identificadas | Se identifican al menos 3 fricciones accionables (no solo "el precio") |

### Métricas cuantitativas (formulario)

| Métrica | Umbral mínimo para avanzar |
|---------|--------------------------|
| Valor general promedio | ≥ 4.0 / 5.0 |
| Comprensión del producto promedio | ≥ 3.5 / 5.0 |
| Utilidad para informes promedio | ≥ 3.5 / 5.0 |
| Interés en piloto: "Sí" + "Tal vez" | ≥ 60% de participantes |
| Incidentes de privacidad | 0 |

---

## Criterios para avanzar a la siguiente fase

Se considera que el piloto fue exitoso y se puede avanzar a **PROMPT 16 (mejoras post-piloto)** si se cumplen al menos 4 de estos 5 criterios:

1. Al menos 3 participantes completaron la sesión de demo completa.
2. El valor general promedio en el formulario es ≥ 4.0.
3. Al menos 1 participante creó un curso real y probó un módulo de IA.
4. Las fricciones principales están identificadas y son accionables.
5. No se detectaron incidentes de privacidad ni errores críticos en producción.

---

## Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|-------------|---------|-----------|
| El docente no distingue PROFEA de "IA que escribe sola" | Media | Alto | Usar frases clave del guion; mostrar primero el flujo de revisión |
| Error técnico en producción durante la demo | Baja | Alto | Tener `/app/demo-piloto` como respaldo (estático, sin auth) |
| El docente tiene preocupaciones de privacidad no resueltas | Media | Medio | Responder con Ley 21.719 y pseudonimización; no presionar |
| No se consiguen participantes suficientes | Media | Medio | Ampliar red: aliados, contactos del colegio, redes docentes |
| Feedback muy positivo sin críticas útiles | Baja | Medio | Preguntar explícitamente "¿qué cambiarías antes de usarlo?" |
| Docente usa datos reales sensibles sin protocolo | Baja | Alto | Aclarar en el guion que el demo usa datos ficticios; no presionar a ingresar datos reales en la sesión inicial |
| El formulario de feedback no se completa | Media | Medio | Completarlo en el momento; tener versión impresa |
| GitHub auto-deploy no conectado produce versión desactualizada | Baja | Bajo | Verificar commit desplegado en Vercel antes de cada sesión |

---

## Próximas decisiones post-piloto

Al completar el piloto, tomar estas decisiones con datos:

| Decisión | Insumo necesario | Fecha sugerida |
|----------|-----------------|----------------|
| ¿Qué módulo es el más urgente de mejorar? | Formularios + observaciones | Dentro de 72 hs del cierre |
| ¿Hay fricciones de UX que bloquean la adopción? | Observaciones durante demo | Al finalizar cada sesión |
| ¿Se avanza a más docentes piloto? | Métricas de éxito completas | Al final del período |
| ¿Se habilita período de prueba sin guia? | Solo si comprensión ≥ 4/5 | Al completar 3 sesiones |
| ¿Se prioriza modelo de precios? | Solo si ≥ 3 preguntan por precio | Post-piloto |
| ¿Se inicia PROMPT 16 (plan de mejoras)? | Fricciones priorizadas | Inmediatamente después |

---

## Materiales del piloto

| Material | Archivo |
|----------|---------|
| Guion de demo | `docs/PILOT_DEMO_SCRIPT.md` |
| Formulario de feedback | `docs/PILOT_FEEDBACK_FORM.md` |
| Checklist de observación | `docs/PILOT_OBSERVATION_CHECKLIST.md` |
| Estado actual del producto | `docs/CURRENT_PROJECT_STATUS.md` |
| Release notes | `docs/RELEASE_NOTES_v0.1.0_PILOT.md` |
| Handoff técnico | `docs/TECHNICAL_HANDOFF_PILOT.md` |

---

## Contacto y acceso

| Ítem | Valor |
|------|-------|
| Email piloto | `contacto@profea.cl` |
| Demo sin registro | `https://profeaplus.vercel.app/app/demo-piloto` |
| Landing pública | `https://profeaplus.vercel.app/conoce-profea` |
| App producción | `https://profeaplus.vercel.app` |
| Registro | `https://profeaplus.vercel.app/signup` |
