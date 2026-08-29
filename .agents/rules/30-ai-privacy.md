# IA, privacidad y revisión docente — Profe A+

Aplicar a gateway, LangGraph, prompts, grading, informes, memoria, adjuntos y usage.

- Todo flujo IA sensible debe usar el runtime/gateway canónico y metadata de safe context.
- Exigir legal acceptance server-side cuando corresponda.
- Minimizar payload; usar alias y solo evidencia elegible.
- No enviar imágenes/PDF/bytes/Base64/filename/metadata en bruto al proveedor.
- Extraer localmente, normalizar, sanear y redactar antes de llamadas externas.
- Fallar cerrado: sin payload parcial ante errores.
- Resultado IA = borrador; persistencia sensible exige revisión/aprobación docente.
- No activar AulaGuard; mantener observe_only/shadow/simulate.
- No reintroducir créditos, saldos, recargas o costo visible.
