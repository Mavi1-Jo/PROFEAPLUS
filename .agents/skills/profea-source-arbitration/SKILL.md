---
name: profea-source-arbitration
description: Resuelve autoridad y vigencia de fuentes de Profe A+ por dominio, protegiendo la decisión explícita más reciente del owner frente a docs/código legacy.
---
# Source Arbitration — Profe A+

1. Separa dominio: DECISIÓN DE PRODUCTO, ESTADO DE IMPLEMENTACIÓN, ESTADO DE CIERRE, EVIDENCIA DE TEST.
2. Producto: decisión explícita más reciente del owner + `profea-product-contract.json`/MASTER_DECISIONS vigentes. Código antiguo NO puede redefinir producto.
3. Implementación: bytes actuales + tests conductuales + esquema real; documentación no cierra una feature si el código contradice.
4. Cierre: Closure Engine físico, salvo evidencia concreta de regresión del propio Closure Engine; nunca inventes Stage.
5. Evidencia: debe corresponder al hash actual; evidencia stale no gobierna.
6. Clasifica CURRENT, HISTORICAL, STALE o CONTRADICTORY y fecha/ordena fuentes relacionadas.
7. Ante dos decisiones actuales incompatibles, cambio comercial/legal/Production o falta de base suficiente: `HUMAN_DECISION_REQUIRED`.
8. Nunca cambies el contrato para acomodarlo a una implementación legacy.
9. Entrega al Planner hechos compactos, incertidumbres, rutas y autoridad usada.
