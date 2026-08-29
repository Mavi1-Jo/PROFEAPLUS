---
name: profea-safe-implementation
description: Implementa cambios aprobados de Profe A+ mediante micro-diffs, sin refactors adyacentes ni pérdida de trabajo. Usar después de aprobar un plan.
---
# Safe Implementation
- Confirma alcance/criterios aprobados.
- Reutiliza patrones existentes y modifica el mínimo número de archivos/líneas.
- No sobrescribas cambios preexistentes.
- No cambies dependencias, contratos, rutas o DB fuera del alcance.
- Mantén errores públicos seguros.
- Revisa el diff tras cada bloque coherente.
- No commit, push, merge ni deploy salvo autorización.
- No debilites tests ni añadas bypasses para obtener PASS.
- En Decision Loop respeta `allowedFiles`; otra ruta debe pasar por Planeador + governor y quedar dentro del `scopeEnvelope`.
