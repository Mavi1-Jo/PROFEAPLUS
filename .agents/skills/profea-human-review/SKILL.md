---
name: profea-human-review
description: Implementa y verifica human-in-the-loop pedagógico en grading, mensajes, memoria y persistencia sensible de Profe A+.
---
# Human Review
- IA produce draft/sugerencia; nunca nota final, sanción o comunicación definitiva sin docente.
- Demostrar draft -> edición humana -> aprobación -> persistencia atómica -> reload.
- Antes de aprobación no debe existir estado definitivo ni side effect equivalente.
- Rechazo/cancelación no persiste resultado sensible.
- Prueba concurrencia/idempotencia cuando aprobación sincroniza más de una tabla.
