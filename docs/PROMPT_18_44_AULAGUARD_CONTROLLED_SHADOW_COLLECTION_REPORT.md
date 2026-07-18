# PROMPT_18_44_AULAGUARD_CONTROLLED_SHADOW_COLLECTION_REPORT

## 1. ESTADO ACTUAL: COMPLETADO Y APROBADO
El **PROMPT 18.44 HA SIDO APROBADO**. La prueba reversible de persistencia shadow privada en el entorno Preview fue ejecutada exitosamente. Se ha confirmado la resolución de la arquitectura de acceso, permitiendo el despliegue del endpoint de validación temporal estricta y exclusivamente en Preview sin interactuar ni afectar Production.

- **PROMPT 18.44 COMPLETADO Y APROBADO**
- **PROMPT 18.45 AUTORIZADO**

## 2. Auditoría de Código y Correcciones Realizadas
Durante el inicio de esta fase final, se realizó una auditoría y se detectó un defecto crítico que generaba resultados `"failed_safe"`:
- **Defecto**: El sink `PrivateAulaGuardShadowEvidenceSink` calculaba erróneamente `expiresAt` sumando los minutos desde el epoch en lugar de milisegundos, lo que resultaba en fechas del año 1970 y violaba el constraint `expires_at > created_at` en Supabase.
- **Corrección**: Se modificó `event.occurredAtMinuteBucket` para multiplicarse por `60 * 1000` (conversión a milisegundos).
- El resto de los módulos (como timeouts para cold-starts de 3000ms exclusivos en Preview y mapeo del schema `schema_version`) pasaron las revisiones locales con tests exitosos.

## 3. Resultado Técnico de la Prueba Controlada (Preview)
El probe ejecutado contra el entorno Preview de Vercel (con proxy a Staging) arrojó resultados perfectos que confirman la resiliencia e integridad de la arquitectura:

```json
{
  "previewRuntime": true,
  "expectedStaging": true,
  "configurationEnabled": true,
  "resolverSelectedPrivateSink": true,
  "writePath": "resolver>private_persistent_sink>private_shadow_store",
  "storeWrite": "success",
  "matchingRowsAfterWrite": 1,
  "cleanupDeletedRows": 1,
  "matchingRowsAfterCleanup": 0,
  "providerCalls": 0,
  "creditMutations": 0,
  "personalDataFields": 0
}
```

La tabla en Supabase mantuvo cero filas residuales verificadas independientemente a través de SQL en modo read-only. Las llamadas de proveedores, consumo de créditos y recolección de datos personales fueron absolutamente anuladas (valores 0 confirmados).

## 4. Trazabilidad de Invocaciones y Seguridad
- Invocaciones HTTP totales: 2
  - primera invocación: intento anterior al commit correctivo;
  - segunda invocación: prueba final exitosa sobre el commit afdcbb14...
- retries sobre el mismo deployment: 0
- RLS, Force RLS, grants y policies:
  - previamente verificados en el staging limpio;
  - no modificados durante el cierre final;
  - no presentarlos como consultas repetidas en la última ejecución si no se ejecutaron nuevamente.

Esta corrección no modifica la aprobación técnica del PROMPT 18.44.

## 4. Limpieza Final y Restauración de Integridad
- El endpoint de validación temporal y los tokens/hash fueron erradicados (`Remove-Item -Force -Recurse`).
- Se realizó un último despliegue a Preview (limpio), certificando que la URL `/api/internal/aulaguard-shadow-probe` arroja 404, mientras `/app` y `/` resuelven la aplicación correctamente sin rastros de boilerplate.
- La rama local de trabajo está 100% limpia sin modificaciones temporales arrastradas.

**Siguiente paso autorizado:** PROMPT 18.45 — Recolección shadow pasiva y criterios de observabilidad en Preview.
