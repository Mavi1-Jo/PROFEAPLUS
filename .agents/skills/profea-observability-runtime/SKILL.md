---
name: profea-observability-runtime
description: Completa entorno, AI Orchestrator y telemetría de Profe A+ con fail-fast, persistencia PII-safe y retención.
---
# Runtime & Observability
- Contrato de env por local/test/preview/staging/prod; validar presencia/formato y fail-fast en paths que lo requieren.
- No leer/imprimir secretos ni `.env*`; usar nombres de variables, nunca valores.
- Orchestrator: implementación real o inaccesible por diseño; no dejar NotImplemented alcanzable desde producto.
- Telemetría operativa persistida, mínima, PII-safe, con retención/TTL y ownership/admin boundary.
- No convertir AulaGuard observe-only en enforcement.
- Logs públicos/provider errors pasan por mapper seguro.
