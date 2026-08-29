---
name: profea-commercial-usage
description: Completa comercial/Usage Profe A+ manteniendo Free + Profe A+ USD22, MercadoPago staging, límites server-side y legacy credits no reactivable.
---
# Commercial + Usage
- Visible: Gratis + Profe A+ USD 22/mes; sin créditos/saldo/recarga/costo por operación.
- `runWithProfeaUsage` es ruta moderna única; fallar cerrado si entitlement/usage necesario no puede leerse o persistirse.
- Límites Free server-side también para recursos no IA definidos por contrato (cursos/alumnos/exports/share/historial).
- Legacy credits puede permanecer por historia/esquema, pero cero UI, checkout, autorización o consumidor moderno reactivable.
- MercadoPago solo local/staging; Production bloqueada.
- No inventes tasa CLP ni cambio comercial: si USD22 vs CLP requiere decisión no fijada, HUMAN_DECISION_REQUIRED.
- Claims comerciales solo para capacidades demostrables.
