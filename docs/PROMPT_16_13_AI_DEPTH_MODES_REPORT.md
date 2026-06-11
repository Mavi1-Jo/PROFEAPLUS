# Reporte de Implementación: Modos de Profundidad IA (16.13)

## Resumen Ejecutivo
Se ha completado la fase **16.13 — Renombrar modos IA y aplicar pesos internos sin créditos visibles**.
El objetivo principal era reemplazar la terminología legacy orientada a "costo" o "créditos" ("Ahorro", "Estándar", "Completo") por un enfoque basado en la **profundidad** y la experiencia del usuario ("Rápido", "Recomendado", "Avanzado").

Esta refactorización permite mantener un control de recursos interno sin exponer conceptos transaccionales, en línea con la filosofía de suscripción plana de **PROFEA+**.

## Cambios Principales

### 1. Centralización de Lógica de Modos IA
Se creó el archivo `src/lib/ai-modes.ts` que actúa como la única fuente de verdad para los modos de IA. Este archivo exporta:
- `AI_MODES_UI`: Un listado seguro para renderizar en la UI con las nuevas etiquetas y descripciones (ej. "Rápido", "Recomendado", "Avanzado").
- `getAiModeWeight()`: Función que convierte un modo legacy o UI en un multiplicador de peso interno. `Avanzado` pesa el doble (x2) que `Recomendado`.
- `getSuggestedTier()`: Función que mapea los modos a los *tiers* de modelo subyacentes (`standard`, `advanced`), asegurando que las solicitudes que exigen profundidad utilicen modelos más capaces.

### 2. Refactorización de Componentes de Interfaz
Se actualizaron todos los componentes que exponen los "Modos de Crédito" para usar las nuevas nomenclaturas y descripciones limpias.
Componentes actualizados incluyen:
- `AiCreditModeSelector`
- `AiCreditConfirmationDialog`
- `MonthlyPlanForm`
- `MonthlyPlanWizard`
- `MonthlyPlanGenerateMaterialButton`
- `MonthlyPlanList` y `MonthlyPlanDetailHeader`
- `TestPrepWizard`

### 3. Actualización del Puente de Consumo (`profea-usage.ts`)
La función `runWithProfeaUsage` ahora intercepta explícitamente la propiedad `mode` del input. Utiliza las utilidades de `ai-modes.ts` para multiplicar dinámicamente el `taskDef.weight` por el multiplicador del modo (ej. x2 para Avanzado). Además, promueve el `defaultTier` de la tarea a `"advanced"` si el usuario seleccionó un modo Avanzado y la tarea no era pesada por defecto. 
Esto aplica la política de uso justo internamente (rate limits), consumiendo recursos de manera proporcional al esfuerzo solicitado por el usuario.

## Reglas y Directivas Cumplidas
- **Sin Migraciones**: No se modificaron esquemas de base de datos (`supabase/migrations`). La compatibilidad con los enums legacy (ej. `ahorro`, `standard`, `completo`) sigue activa en la capa de datos.
- **Predeterminados**: El modo `"Recomendado"` (legacy: `"standard"`) sigue siendo la selección por defecto a lo largo de la aplicación.
- **Sin Exposición**: Ninguna cadena visible hace alusión a "créditos", "saldo", "modelos baratos", etc.
- **Seguridad y Hardening**: No se tocó infraestructura crítica (`requireAdmin()` o rutas de Production).
- **Control de Calidad**: El proceso de compilación `npm run build` y validación de tipos `tsc` se ejecutan sin errores (Exit code: 0).

## Próximos Pasos Recomendados
1. Monitorear el `Admin Usage Dashboard` para validar que el consumo "Advanced" (ahora accionado desde el selector UI) refleja los multiplicadores esperados y está funcionando bien en Staging/Production sin desencadenar bloqueos indeseados.
2. Confirmar que la compatibilidad hacia atrás en los historiales de planificación y test-prep no presente regresiones en su visualización (los chips de UI mapean los valores crudos correctamente).
