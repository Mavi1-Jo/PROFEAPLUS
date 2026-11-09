# PROFE A+ — RUNBOOK OPERACIONAL

> Este runbook cubre desarrollo local, Staging y Vercel Preview.
> **No autoriza Production.**

## 1. Bootstrap local

```bash
git clone -b feature/aiorch-eco-p0-telemetry https://github.com/Mavi1-Jo/PROFEAPLUS.git
cd PROFEAPLUS
git rev-parse HEAD
npm ci
```

RC certificado:

`d9bce9add745b0de9ce60aeca79b17c37a3ff8dd`

Configurar `.env.local` a partir de `.env.example` usando secretos entregados por canal seguro.

Luego:

```bash
npm run dev
```

## 2. Gate local antes de entregar cambios

```bash
npm run test:types
npm run lint:ratchet
npm run build
npm test
```

Baseline certificado:
- TypeScript: 0 errores
- lint ratchet: PASS
- build: 49 páginas
- tests: 201/201 archivos
- 2098/2098 casos
- 0 failed
- 0 skipped
- 0 unhandled

Si el conteo de tests aumenta legítimamente, el criterio principal sigue siendo: **0 fallos y 0 errores no manejados**.

## 3. Supabase local

Comandos habituales:

```bash
npx supabase start
npx supabase status
```

Reset **sólo local**:

```bash
npx supabase db reset
```

Nunca asumir que `db reset` es seguro contra un remoto.

### Crear una migración nueva

```bash
npx supabase migration new <nombre_descriptivo>
```

Editar únicamente la migración nueva.

Luego probar localmente:

```bash
npx supabase db reset
```

y ejecutar los tests correspondientes.

## 4. Estado canónico de Staging

Proyecto:

`profeaplus-staging-clean-20260714`

Ref enmascarado:

`jbwb***jcq`

Estado certificado:
- 80/80 migraciones;
- `EXACT_MATCH`;
- 97/97 tablas públicas con RLS;
- sin migraciones desconocidas;
- sin migraciones pendientes.

### Ver estado de migraciones

```bash
npx supabase migration list
```

Antes de cualquier operación remota, confirmar físicamente que el proyecto enlazado es el Staging canónico.

## 5. Aplicar migraciones a Staging

`npx supabase db push --linked` **MUTA Staging**.

Por lo tanto:

**REQUIERE AUTORIZACIÓN EXPLÍCITA DEL PROPIETARIO.**

Flujo mínimo:
1. verificar rama y HEAD;
2. verificar proyecto Supabase enlazado;
3. ejecutar dry-run;
4. revisar migraciones exactas pendientes;
5. confirmar mecanismo de recuperación;
6. obtener autorización;
7. aplicar;
8. volver a consultar ledger;
9. verificar RLS/RPC/constraints afectados;
10. ejecutar smoke no destructivo.

Dry-run:

```bash
npx supabase db push --linked --dry-run --yes
```

No copiar SQL manualmente a la consola si la migración canónica ya existe.

## 6. Vercel Preview

Proyecto: `profeaplus`
Equipo: `mavi-innovaitions-projects`

Antes de desplegar:

```bash
git rev-parse HEAD
npx vercel@latest whoami
```

Desplegar Preview sólo con autorización:

```bash
npx vercel deploy --target=preview -y
```

Nunca usar una acción de Production como sustituto de Preview.

## 7. Verificación Preview → Staging

Después de un Preview nuevo, comprobar:
- deployment `READY`;
- commit esperado;
- bundle público conectado a `jbwb***jcq`;
- CSP/origin coherentes;
- `/`, `/login` y assets básicos responden;
- no hubo llamadas AI reales;
- no hubo llamadas MercadoPago reales.

No almacenar bypass tokens de Preview en el repositorio ni en documentación.

## 8. Vercel AI Gateway — control de gasto

Consultar:

```bash
npx vercel@latest ai-gateway budgets list
```

Estado certificado:
- scope: project
- project: `profeaplus`
- budget: USD 5
- refresh: monthly

El budget de Vercel es una barrera externa adicional. El guard interno pre-network sigue siendo la primera defensa.

Modificar o eliminar el budget requiere autorización explícita.

## 9. AIORCH

Estado de entrega:

**safe-off**

No habilitar providers reales por conveniencia durante desarrollo.

Cualquier canary con gasto real debe:
- estar autorizado;
- usar presupuesto acotado;
- tener número máximo de requests;
- registrar costo;
- restaurar safe-off al terminar.

## 10. MercadoPago

Estado de entrega:
- implementación endurecida;
- real charging: OFF.

Nunca ejecutar pagos reales, capturas o pruebas que puedan generar un cobro sin autorización explícita.

## 11. Seguridad de datos

Reglas permanentes:
- no imprimir secretos;
- no copiar datos personales a logs de diagnóstico;
- no almacenar prompts/outputs sensibles innecesariamente;
- preservar RLS;
- no usar `service_role` desde cliente;
- no degradar RPCs protegidos a ejecución pública.

## 12. Si una migración falla

1. Detener nuevas escrituras.
2. No hacer “fix manual” improvisado en remoto.
3. Capturar error y ledger.
4. Verificar qué statements alcanzaron a ejecutarse.
5. Revisar mecanismo de backup/recuperación.
6. Escalar al propietario.
7. Preparar una migración correctiva nueva si corresponde.

No reescribir una migración que ya haya sido aplicada remotamente.

## 13. Si Preview falla

1. No promover a Production.
2. Confirmar deployment/commit.
3. Confirmar env scope Preview.
4. Confirmar Supabase ref.
5. Revisar logs sin exponer secretos.
6. Reproducir localmente.
7. Corregir en una rama nueva o autorizada.
8. Volver a pasar gates.

## 14. Production

**Fuera de alcance de este runbook.**

Prohibido sin procedimiento/autorización separados:
- deploy Production;
- promoción de Preview a Production;
- cambios de env Production;
- migraciones Production;
- intervención sobre Supabase Production histórico;
- activación de cobros reales;
- activación AI con gasto real.

## 15. Git

Rama certificada:

`feature/aiorch-eco-p0-telemetry`

No hacer force push sobre la rama certificada.

Para trabajo futuro, preferir una nueva rama de feature/fix y conservar el RC como punto reproducible.

## 16. Antes de pedir revisión

- [ ] HEAD conocido.
- [ ] diff revisado.
- [ ] sin secretos.
- [ ] migraciones nuevas probadas localmente.
- [ ] typecheck PASS.
- [ ] lint ratchet PASS.
- [ ] build PASS.
- [ ] tests PASS.
- [ ] Staging no fue mutado sin autorización.
- [ ] Preview no fue desplegado sin autorización.
- [ ] Production no fue tocada.
