# HOW_TO_RUN_CURSOR — Operación diaria (v1)

## Objetivo
Hacer que Cursor construya el proyecto en modo autopiloto por fases, sin romper nada.

---

## Preparación
1) Abrir repo en Cursor
2) Confirmar que existen:
- docs/RUNBOOK.md
- CURSOR_RULES.md
- contracts/*
- .env.example
- .env.local (solo local)

---

## Instrucción estándar para Cursor (copiar/pegar siempre)
"Lee `docs/RUNBOOK.md` y `CURSOR_RULES.md`.
Ejecuta SOLO la Fase [X] indicada.
No implementes nada fuera de esa fase.
Al terminar, corre `pnpm lint`, `pnpm typecheck`, `pnpm build`.
Si falla, arregla y repite.
Luego actualiza `docs/CHANGELOG.md` con lo hecho.
DETENTE y espera mi confirmación para seguir."

---

## Qué hacer si Cursor se desvía
- Decir: "Revertir cambios fuera de la fase. Enfócate solo en lo pedido."
- Si se complicó: `git reset --hard` al último commit bueno y reintentar fase.

---

## Regla de commits
- Un commit por fase (ideal).
- Mensaje tipo: "Phase X: <resumen>"

---

## Validación mínima humana
Antes de pasar a la siguiente fase:
- App abre sin errores
- Login funciona (si aplica)
- Pantalla de fase funciona
