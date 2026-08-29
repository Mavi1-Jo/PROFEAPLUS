---
name: profea-business-e2e
description: Construye la certificación transversal de negocio Profe A+ sin debilitar módulos ya cerrados.
---
# Business E2E
- Prioriza recorridos docentes reales sobre tests que solo inspeccionan strings/spies.
- Cubrir cursos, estudiantes, alertas, tareas, reforzamiento, resumen, recursos, banco, documentos, mensajes, quality, monthly planning, Test Prep y billing.
- Incluir mobile navigation, multi-tenant/cross-tenant, human approval y pagos sandbox cuando corresponda.
- Reutiliza fixtures sintéticos y entorno local; no Production.
- Un fallo revela defecto: arreglar producto o fixture inválido con evidencia; nunca bajar expected.
- Stage 10 protege todos los requisitos ya FULFILLED.
