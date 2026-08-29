---
name: profea-ai-privacy
description: Revisa o implementa flujos IA de Profe A+ con minimización, safe context, legal acceptance, redacción PII, gateway y revisión docente. Usar en Gemini, LangGraph, grading, informes, memoria y adjuntos.
---
# AI Privacy
Checklist obligatorio:
- autenticación y ownership antes de procesar;
- legal acceptance server-side;
- payload mínimo y alias;
- adjuntos procesados localmente;
- cero bytes/Base64/filename/metadata al proveedor;
- Data Safety Check y runtime canónico;
- mensajes públicos seguros y fail-closed;
- borrador revisable y aprobación docente;
- tests de fuga y cross-tenant.
No certifiques privacidad solo por spies o mocks si falta un flujo real.
