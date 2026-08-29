---
name: profea-exports
description: Diseña/revisa exports y share links Profe A+ con auth, ownership, cross-tenant, MIME/filename seguro, expiración/revocación y PDF/DOCX reales.
---
# Exports
- Toda ruta privada exige sesión y owner scope server-side antes de leer/generar.
- Test cross-tenant y recurso inexistente sin enumeración.
- Signed URLs: TTL corto, no logging, revocación/estado cuando aplique.
- `Content-Type`, `Content-Disposition`, filename y cache headers seguros.
- HTML dinámico: insertar texto de forma segura; no concatenar datos no confiables a `document.write`.
- PDF prometido = archivo PDF real y verificable; no `window.print()`.
- No exponer Storage path, token, provider o metadata interna.
