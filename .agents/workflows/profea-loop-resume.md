# /profea-loop-resume

En conversación nueva, primero `/profea-account-resume` cuando hubo cambio de cuenta. `/profea-resume` queda reservado al Closure Engine macro.
Luego ejecuta `node .agents/scripts/profea-loop-controller.mjs resume`.
Si devuelve `LOOP_RESUMED`, ejecuta status y continúa únicamente desde `nextAction`.

No llames ni avances el Closure Engine desde este workflow. Si `.profea-closure/CURRENT_STAGE.json` cambió desde el inicio del loop, el controller debe detenerse con `PARENT_CLOSURE_CHANGED`.
