# PROMPT 16.12 — Admin Usage Dashboard v2

## 1. Objetivo
Mejorar el Admin Usage Dashboard para que sea más útil operativamente, permitiendo filtrar eventos, detectar anomalías automáticamente mediante alertas internas y extraer datos sanitizados para auditorías externas, sin comprometer en ningún momento la privacidad de los usuarios ni la configuración de producción.

## 2. Alcance
- **Dashboard Admin:** Modificado para incluir componentes interactivos de filtrado.
- **Service Actions:** Ajustadas para procesar múltiples parámetros y retornar señales analíticas.
- **Seguridad:** Mantenimiento estricto del guard `requireAdmin()`.
- **Restricciones:** No se tocó MercadoPago, Checkout, Webhooks, Supabase remoto ni Production.

## 3. Filtros implementados
Se implementaron los siguientes filtros estáticos (UI -> Server Action) mediante query params estándar sin requerir Client Components complejos:
- **Rango temporal:** 24h, 7d (default) y 30d.
- **Estado:** Todos, Permitidos, Bloqueados, Degradados.
- **Task class:** Listado dinámico de todas las clases disponibles en el rango.
- **Operación:** Listado dinámico de todas las operaciones disponibles en el rango.

## 4. Alertas internas
Se incluyó un bloque de validación heurística que expone alertas cuando se exceden umbrales anómalos:
- **Alta tasa de bloqueos:** Si `bloqueos / total > 25%` en el rango seleccionado.
- **Alta degradación:** Si `degradaciones / total > 30%` en el rango seleccionado.
- **Uso heavy alto:** Si eventos de clase `heavy` superan el 20% del total.
- **Cooldowns activos:** Si existe al menos 1 límite temporal activo actualmente.
- **Proveedor inestable:** Si más del 5% de bloqueos se deben a "provider" o "rate limit".

## 5. Eventos recientes
- La tabla ahora expone los últimos **50** eventos (ampliado desde 20) que coinciden con los filtros aplicados.
- Se incorporaron badges para "Bloqueado", "Degradado", y se mejoró la lectura de motivos ("OK" vs "Razón del bloqueo").
- El usuario se muestra completamente enmascarado (`user_****XXXX`).

## 6. Export CSV sanitizado
- Se agregó el botón `Exportar CSV Sanitizado` habilitado únicamente para administradores.
- Exporta localmente y de forma limpia (client-side build Blob) los datos en pantalla con las siguientes columnas permitidas: `created_at, operation, task_class, requested_tier, applied_tier, task_weight, was_blocked, was_degraded, block_reason, masked_user`.

## 7. Seguridad y permisos
- **No Autenticado:** Recibe Error/404 al intentar cargar.
- **Usuario Normal:** El guard `requireAdmin()` bloquea la carga de datos del dashboard y no puede ver el CSV (que vive solo en la vista Admin).
- **Service Role:** Permanece aislado en la acción del servidor y detrás de validación admin.

## 8. Sanitización
Todos los datos salientes, tanto en pantalla como en el CSV, cumplen con la estricta política:
- **NO emails expuestos.**
- **NO user IDs expuestos completos.** (Se envía el `slice(-4)` ofuscado).
- **NO metadata expuesta.**
- **NO prompts, contenido IA ni nombres de estudiantes.**

## 9. Índices futuros recomendados
*Documentación técnica; NO SE EJECUTARON MIGRACIONES EN ESTA FASE.*
Para mantener una buena performance cuando la tabla `ai_usage_events` crezca considerablemente, se recomienda evaluar los siguientes índices en la próxima ventana de mantenimiento en la base de datos de producción:

```sql
-- create index on ai_usage_events (created_at);
-- create index on ai_usage_events (user_id, created_at);
-- create index on ai_usage_events (operation, created_at);
-- create index on feature_cooldowns (cooldown_until);
```

## 10. QA visual
- Dashboard renderiza correctamente todos los filtros, alertas condicionales y tabla.
- Botón de CSV genera descarga correcta.
- `/app/billing` y `/app` (rutas normales) operan sin cambios.

## 11. Qué NO se tocó
- MercadoPago (Keys, Access Tokens, Webhooks, Scripts).
- Entornos de Producción (BD ni Hosting).
- Migraciones locales de Supabase.
- `.env.local` y secretos del sistema.

## 12. Validaciones
- `npm run lint`: 0 Errores.
- `npx tsc --noEmit`: 0 Errores.
- `npm run build`: Ejecución exitosa.

## 13. Seguridad
- No se expuso ninguna API Key.
- No se realizó un git push accidental hacia remote origin.

## 14. Riesgos pendientes
Ninguno bloqueante para esta iteración. A futuro el renderizado server-side podría demorar si el rango de `30d` acumula millones de filas, por lo que los índices documentados en el punto 9 serán fundamentales antes del lanzamiento público general.

## 15. Próximo paso recomendado
Revisar analíticas y logs tras las primeras 48 horas de uso real en Staging, y evaluar la incorporación de los índices SQL si los tiempos de respuesta del panel superan los 500ms.
