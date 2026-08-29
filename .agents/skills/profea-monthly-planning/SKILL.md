---
name: profea-monthly-planning
description: Completa Planificación mensual Profe A+ preservando M01-M05 y cerrando transacciones, state machine, concurrencia, IA segura y E2E.
---
# Monthly Planning
- Preserva CRUD/wizard, documento opcional, mapa semanal, aprobación gradual, materiales y enlace a Test Prep.
- Regenerar semanas debe ser una operación DB atómica (RPC/nueva migración si procede), con rollback real; nunca DELETE exitoso seguido de INSERT independiente que pueda dejar cero semanas.
- Define estado y transiciones válidas; rechaza transiciones inválidas server-side.
- Idempotencia/concurrencia: doble submit no duplica ni pierde semanas/materiales.
- Save/reload/archive deben conservar estado.
- IA usa safe context + Usage/gateway canónico; copy sin provider y sin modo legacy.
- Cierra con integración local + E2E create/analyze/approve/generate/adjust/archive/reload + cruce Test Prep.
