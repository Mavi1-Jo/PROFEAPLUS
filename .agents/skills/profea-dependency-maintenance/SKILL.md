---
name: profea-dependency-maintenance
description: Gestiona cambios excepcionales de dependencias de Profe A+ fuera de Decision Loops, con aprobación humana y lockfile reproducible.
---
# Dependency Maintenance
- Dentro de Decision Loop package.json/package-lock son Oracle Infrastructure y no se editan.
- Si una capacidad realmente requiere dependencia nueva: detén loop, documenta alternativa sin dependencia y necesidad concreta.
- Requiere aprobación humana de paquete/versión/razón; luego mantenimiento macro local.
- No `npm update` amplio; cambio mínimo, lockfile coherente, audit de licencia/seguridad razonable y gates globales.
- Sin red/instalación automática si no fue autorizada.
