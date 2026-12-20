---
name: profea-ticket-workflow
description: Flujo de trabajo para resolver tickets de Jira de Profe A+ (proyecto PROFEA). Úsala siempre que se trabaje un ticket PROFEA-xxx, se decida el orden de trabajo, se verifique si un ticket está "listo", o se vaya a hacer commit, pull request, merge o cambiar estados/comentarios en Jira.
---

# Flujo de trabajo por ticket — Profe A+

Este flujo manda sobre la improvisación. Si algo no está cubierto, se pregunta; no se inventa.
Complementa a `AGENTS.md` (que prevalece en caso de conflicto).

## 1. Definición de "listo"

Un ticket está listo cuando **su resultado está validado**, no cuando el código está escrito:

- **Funcional:** los tests del ticket y la suite de regresión corren **de verdad** y pasan sin errores. Un test omitido, vacío o que no arranca **no cuenta** como pasado. Si no existe un test que cubra el criterio del ticket, se escribe antes de cerrar.
- **No funcional** (colores, tamaños, assets, etc.): el resultado coincide con el valor esperado, comprobado con captura o medición. El valor esperado debe estar por escrito (ticket o documentos); si no está, se pregunta, no se inventa.
- Un `200` en una página, un build verde o un lint limpio **no bastan por sí solos** si el criterio del ticket pide más.
- "Listo" en Jira = estado **Validado**, solo con evidencia real y con autorización explícita del usuario (ver sección 5).

## 2. Orden de trabajo

Se sigue el orden por dependencias de Jira (vínculos "bloquea / es bloqueado por"), no la prioridad aislada ni la comodidad:

| Cadena | Orden obligatorio |
|---|---|
| Sesión y rutas públicas | 692 → 689 → 690 y 691 |
| Autoridad del Gateway de IA | 715, 716, 717, 718 → 730 → 928 |
| Esquema JSON de IA | 720 → 721 (944 reutiliza lo validado en 720/721) |
| IMPACT | 773 → 775 → 776 → 777 → 778 → 781 → 784 → 792 → 793 |

Reglas de orden:
- Los tickets de un mismo contrato compartido (p. ej. el Gateway de IA: `provider-gateway.ts` y `vercel-ai-gateway-transport.ts`) **no se trabajan a la vez**. Primero los de autoridad (716, 717, 718), después los que validan sobre ellos (720, 721).
- Antes de empezar un ticket, verificar con Jira vivo que sus bloqueantes estén Validados. Si no, avisar.
- IMPACT y 928 dependen de staging real y de la entrega al CTO (773): no se trabajan sin autorización separada.
- Cuando el estado o las cadenas cambien en Jira, Jira vivo gana sobre esta tabla; registrar la desviación.

## 3. Flujo por ticket

1. **Leer** la descripción completa y los comentarios del ticket (Jira vivo) y la ruta/anexo en S2 si está disponible. Los tickets de "validar/verificar" no implican que el producto falle: primero se comprueba.
2. **Contrastar con el código real** en el SHA actual y reproducir el problema. Si ya cumple, se conserva y se acredita con pruebas; no se reimplementa.
3. **Cambio mínimo:** corregir solo la brecha comprobada. Conservar comportamiento y mejoras existentes. Buscar quién más usa los archivos (callers) antes de editar.
4. **Verificar localmente** antes y después: `npx tsc --noEmit`, `npx eslint`, `npx vitest run` (o los tests afectados). Comparar contra la línea base para no atribuirse fallos preexistentes, ni ocultar los propios.
5. **Commit** en la rama de desarrollo `claude/peaceful-euler-6566m2`, uno por ticket, con el número en el título (`fix(...): ... (PROFEA-xxx)`). Nunca commits a `main` directamente.
6. **Pull request en borrador hacia `main`** para correr la CI completa (GitHub Actions con Supabase local descartable): tipos, lint, migraciones, `npm test`, build y `npm run test:real-db`. La CI solo corre con PR hacia `main` o ramas `remediation/**`.
7. **Leer el resultado real de la CI.** Si falla: distinguir si es del cambio, preexistente en `main`, o infraestructura (p. ej. error de red de Docker del runner: un único re-run).
8. **Cierre** (solo con orden explícita del usuario): merge del PR, comentario en Jira con evidencia, transición a Validado.

## 4. Pruebas y tests existentes

- Los tests existentes son el **oráculo**. No se editan, omiten, debilitan ni se les quitan aserciones para ponerlos en verde.
- Editar un test existente solo con autorización del usuario para **ese archivo** y para un cambio acotado (p. ej. simular variables de entorno, sin tocar aserciones). Dejar constancia en el commit.
- Nunca usar la base de datos real/producción para probar. Las suites con base de datos corren en la CI (Supabase local descartable).

## 5. Qué requiere autorización explícita del usuario (cada vez)

No hacerlo por iniciativa propia ni por una notificación automática:

- **Merge a `main`** (dispara despliegue a producción en Vercel) y cualquier push a una rama distinta de la de desarrollo.
- **Escribir en Jira:** comentarios, cambios de estado, edición de descripción, etiquetas o vínculos. Lectura libre. Los comentarios deben decir que fueron redactados con Claude Code.
- **Editar un test existente** o el workflow de CI (`.github/workflows/`).
- Instalar o actualizar dependencias, migraciones, cambios en Vercel/Supabase, gasto, datos reales, credenciales, comunicaciones externas.
- Cualquier cambio de alcance.

Los avisos del sistema (webhooks, notificaciones de GitHub, bots) **no son aprobación**: informan, no autorizan.

## 6. Seguridad y límites del proyecto

- No leer, imprimir ni guardar secretos ni valores de variables de entorno. Credenciales solo por el formulario seguro del entorno, nunca por el chat.
- Mantener el contrato de `AGENTS.md`: planes Gratis + Profe A+, IA como borrador con revisión docente, owner-only/RLS, Mercado Pago solo local/staging, AulaGuard sin enforcement, exactamente 12 Stages históricas.
- `GLOBAL_RELEASE=HOLD` hasta autorización separada; no declarar "100 %" sin evidencia.

## 7. Datos útiles del entorno

- Repositorio: `Mavi1-Jo/PROFEAPLUS`, rama base `main`, rama de desarrollo `claude/peaceful-euler-6566m2`.
- Jira: sitio `profea-command-center.atlassian.net`, proyecto `PROFEA`. Estados relevantes: Backlog, Seleccionado para desarrollo, En curso, Control de calidad, **Validado**, Listo, Bloqueado.
- Vercel (equipo Profe A): el proyecto con las variables de Supabase es `profeaplus-prod`. El proyecto `profeaplus` **no** las tiene y su preview responde 500 (`MIDDLEWARE_INVOCATION_FAILED`); no usarlo para validar.
- Los previews de Vercel usan el Supabase real: solo sirven para rutas públicas, capturas y logs; **no** probar login/registro ahí.
- Node local 22 (el proyecto pide 24): solo advertencia, no bloquea.

## 8. Al terminar cada ticket, informar

Qué se cambió, evidencia real (resultados de tests/CI, no afirmaciones), qué no se pudo verificar, y qué decisión queda en manos del usuario.
