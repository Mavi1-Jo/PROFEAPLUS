# PROFE A+ — HANDOFF

> **Estado canónico de entrega técnica**
> Fecha de certificación: 2026-09-17
> Rama certificada: `feature/aiorch-eco-p0-telemetry`
> Release Candidate certificado: `d9bce9add745b0de9ce60aeca79b17c37a3ff8dd`
> Estado: `READY_FOR_DEVELOPER_HANDOFF=True`

## 1. Propósito

Este documento es el punto de entrada para cualquier desarrollador que reciba PROFE A+.

Su objetivo es dejar explícito:
- qué versión debe usar;
- qué entorno está certificado;
- cómo reproducir el proyecto;
- qué servicios externos necesita;
- qué está habilitado y qué está deliberadamente deshabilitado;
- qué acciones están prohibidas sin autorización explícita;
- cómo interpretar la documentación histórica.

No contiene secretos.

## 2. Regla de fuente de verdad

Cuando exista una contradicción, usar esta precedencia:

1. evidencia física actual del repositorio, base de datos, tests y runtime;
2. instrucciones explícitas más recientes del propietario;
3. este paquete de handoff asociado al RC certificado;
4. documentación técnica vigente posterior a este cierre;
5. documentación histórica y reportes antiguos.

Los documentos históricos no deben borrarse sólo por estar obsoletos. Contienen evidencia útil, pero no deben usarse para inferir el estado actual si contradicen este handoff o el estado físico del sistema.

Ver `DOCUMENTATION-GOVERNANCE.md`.

## 3. Estado certificado actual

### Git
- Repositorio: `https://github.com/Mavi1-Jo/PROFEAPLUS.git`
- Rama certificada: `feature/aiorch-eco-p0-telemetry`
- RC: `d9bce9add745b0de9ce60aeca79b17c37a3ff8dd`
- Fingerprint SHA-256 del árbol Git certificado: `687c20d451d331ab3031b137c93b4ccaf8638012b5ab46235f26b6f035bc2760`
- Local y remoto certificados sin divergencia.
- Las migraciones finales `20260915000020` y `20260916000021` están publicadas en GitHub.

### Staging Supabase
- Proyecto: `profeaplus-staging-clean-20260714`
- Ref enmascarado: `jbwb***jcq`
- Migraciones: `80/80`
- Relación con repositorio: `EXACT_MATCH`
- Migraciones desconocidas: ninguna
- Migraciones pendientes: ninguna
- Tablas públicas con RLS: `97/97`

### Vercel Preview
Preview certificado:

`https://profeaplus-5f9maxcz0-mavi-innovaitions-projects.vercel.app`

- Estado: `READY`
- Commit desplegado: RC exacto `d9bce9a...`
- Binding Preview → Supabase Staging: certificado.
- No promover a Production sin autorización y certificación separadas.

### AI Gateway
- Autenticación certificada: OIDC.
- Vercel AI Gateway Project Budget para `profeaplus`: **USD 5/mes**.
- Guard interno pre-network: certificado.
- Doble protección de gasto: certificada.
- AIORCH live/provider execution: **safe-off**.

### Billing
- Implementación MercadoPago endurecida y certificada a nivel de código/Staging.
- Cobros reales: **deshabilitados**.
- No ejecutar pagos reales sin autorización explícita y una certificación específica.

## 4. Production

**Production NO forma parte de esta entrega certificada.**

Quedan fuera del alcance:
- despliegue a Production;
- migraciones de Production;
- modificación de variables de Production;
- reactivación o intervención sobre proyectos históricos de Production;
- habilitación de AIORCH live con gasto real;
- habilitación de cobros reales.

Cualquier cutover de Production debe tratarse como un procedimiento separado.

## 5. Primer inicio del desarrollador

```bash
git clone -b feature/aiorch-eco-p0-telemetry https://github.com/Mavi1-Jo/PROFEAPLUS.git
cd PROFEAPLUS

git rev-parse HEAD
# Debe ser:
# d9bce9add745b0de9ce60aeca79b17c37a3ff8dd

npm ci
npm run test:types
npm run lint:ratchet
npm run build
npm test
```

Estos pasos fueron reproducidos exitosamente desde un clean clone remoto.

Resultados certificados:
- `npm ci`: PASS
- TypeScript: PASS
- lint ratchet: PASS
- build: 49 páginas
- tests: `201/201` archivos
- test cases: `2098/2098`
- fallos: `0`
- skips: `0`
- errores no manejados: `0`

## 6. Configuración local

1. Copiar `.env.example` a `.env.local`.
2. Solicitar credenciales por un canal seguro.
3. No copiar `.env.local` a Git.
4. No almacenar secretos en documentos, issues, commits o chats.
5. Ejecutar:

```bash
npm run dev
```

`ENVIRONMENT.md` explica el contrato de variables sin publicar valores.

## 7. Accesos para el nuevo desarrollador

### GitHub
Repositorio: `Mavi1-Jo/PROFEAPLUS`

Rol mínimo sugerido para desarrollo normal: colaboración con lectura/escritura sobre ramas de trabajo.

### Vercel
Equipo: `mavi-innovaitions-projects`
Proyecto: `profeaplus`

Acceso suficiente para inspeccionar y, cuando esté autorizado, desplegar Preview.

### Supabase
Proyecto de Staging: `profeaplus-staging-clean-20260714`

Verificar siempre nombre/ref antes de ejecutar una operación remota.

## 8. Antes de cualquier operación remota

Comprobar:
- entorno objetivo;
- proyecto;
- rama;
- commit;
- si la operación escribe;
- si existe autorización explícita.

Si existe duda, detenerse.

## 9. Artefactos locales del propietario que no forman parte del producto

Durante la auditoría se confirmaron artefactos locales no trackeados, por ejemplo:
- `.vscode/`
- `AE1_P0_EXCLUDED_EVIDENCE_PATHS.txt`
- `AE1_P0_INTENDED_COMMIT_PATHS.txt`
- `FINAL_PREPROD_NPM_AUDIT.json`
- `PROFEAPLUS_FINAL_PREPROD_AUDIT_20360c3.zip`

No son requisitos de ejecución. El clean clone pasó sin ellos.

## 10. Orden de lectura

1. `HANDOFF.md`
2. `ENVIRONMENT.md`
3. `RUNBOOK.md`
4. `AUDIT-CLOSURE.md`
5. `DOCUMENTATION-GOVERNANCE.md`

## 11. Regla de oro

El estado certificado es **Staging/Preview listo para desarrollo y handoff**.

Eso NO significa:

> “Production está autorizada”.

No lo está.
