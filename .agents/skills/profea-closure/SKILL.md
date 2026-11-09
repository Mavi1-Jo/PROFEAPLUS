---
name: profea-closure
description: Administra el cierre, certificación de 105 requisitos y reanudación determinista de PROFE A+ en 12 etapas fijas. Usar al ejecutar /profea-stage, /profea-resume o tareas de cierre y certificación de PROFE A+.
---

# SKILL: PROFE A+ CLOSURE ENGINE

## Principios de Cierre
- **12 Etapas Fijas**: La ruta final tiene exactamente 12 etapas. Jamás crear una etapa 13 o sub-etapas (v2, R1, etc.).
- **Coexistencia con Master Run**: La certificación de Stage 12 (PASSED) se mantiene intacta en `.profea-closure/`. Los Master Runs ejecutan fases operativas (`MASTER_PHASE=0, 1, 2...`) sin alterar la certificación histórica.
- **Persistencia y Reanudación**: El estado reside en `.profea-closure/`. En caso de interrupción de cuota o reinicio, reanudar mediante `node tools/profea-closure/controller.mjs resume`.
- **Producción Bloqueada**: Ninguna etapa modifica la producción real ni despliega sin autorización explícita.
- **Adjuntos Efímeros**: Los archivos de evaluación exist de forma efímera durante el procesamiento local, sin persistencia de adjuntos ni almacenamiento permanente de originales.
- **Anti-Loop**: No realizar polling de procesos en segundo plano. Toda ejecución se realiza en foreground con timeouts explícitos.
