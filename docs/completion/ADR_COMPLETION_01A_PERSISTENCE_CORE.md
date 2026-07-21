COMPLETION-01A Persistence Core
estado: Final candidate

36 migraciones en disco
35 históricas + 1 COMPLETION-01A

tablas canónicas:
teacher_rubrics
pedagogical_reports
grading_records
student_memories extendida

evaluations.max_score

ownership real:
courses.user_id
students.user_id

RPC:
approve_grading_record(uuid,numeric)
approve_student_memory(uuid)

RLS y Force RLS
ACL normalizadas
sin privilegios PUBLIC inesperados

state machines:
teacher_rubrics PASS
pedagogical_reports PASS
grading_records PASS
student_memories PASS

GUC productivo:
0 ocurrencias

pgTAP:
193/193 PASS

concurrencia:
144/144 PASS

server actions y repositorios:
PASS

TypeScript:
PASS

lint:
PASS

build:
PASS

Producción:
no tocada

Supabase remoto:
no tocado

Vercel:
no tocado

MercadoPago:
no tocado

AulaGuard:
no activado

tablas legacy no recreadas:
rubrics
assessments
documents

## Evidencia final de cierre

Estado: C01-A completada localmente

Migraciones:
- 36 migraciones totales después de C01-A.
- Migración C01-A aplicada y probada en Supabase local desechable.
- No se tocó Supabase remoto ni Producción.

Persistencia:
- teacher_rubrics
- pedagogical_reports
- grading_records
- student_memories
- evaluations.max_score

Seguridad:
- RLS y Force RLS.
- Ownership mediante courses.user_id y students.user_id.
- RPC approve_grading_record(uuid, numeric).
- RPC approve_student_memory(uuid).
- Protección de transiciones y eliminación.

Resultados funcionales:
- pgTAP: 193/193 PASS.
- Actions tests: PASS.
- Server-actions persistence runner: PASS.
- Concurrency runner: PASS.
- Casos de grading con una operación aprobada y una rechazada por SQLSTATE 23505.
- Restricción: idx_grading_records_single_approved.
- Caso de puntajes diferentes validado contra el ganador real.
- RLS de usuario extranjero: 0 filas.
- RPC extranjera: P0001 / Forbidden.
- Concurrencia real de memorias: PASS.
- Manifiesto de fixtures: 15 UUID únicos.
- Reset posterior: todas las tablas operacionales volvieron a cero.

Gates:
- npx tsc --noEmit: PASS.
- npm run lint: PASS.
- npm run build: PASS.

Integridad:
- 15 artefactos exactos.
- staging previo vacío.
- git diff --check limpio.
- hashes de fuente estables.
- ningún push.
- ningún sistema remoto tocado.
- C01-B no iniciada.

concurrency runner:
63d179ef9cf55bc1ac94ebe5c6afba06c9600047bec2872f51e9c774b7330847

server-actions runner:
3a7dfc57fbbe6f5266b7752a31dc912201d581251d40905b9b37fe9ed9017449

package.json:
8e7321d73cbd182596f3357e308b4cdd745518c33a19ad0e7fabd0efcfdfb2fc

package-lock.json:
6540ec5c95a6521f6d60ed243bc3d465583cabd64adf6d81796a75a89acb6a30

migration:
4c9997191a980ee3dfd94fff1888399558c255f0b351622b34eec8bacd4f0485

pgTAP:
bd267149c37966c5ee610d18dbe9743a7a60565692c7505a2bb398c1685738ec
