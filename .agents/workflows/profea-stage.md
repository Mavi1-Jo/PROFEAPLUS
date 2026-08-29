# WORKFLOW /profea-stage

1. Read `.profea-closure/MASTER_ROUTE.json`.
2. Read `.profea-closure/MASTER_DECISIONS.json`.
3. Read `.profea-closure/CURRENT_STAGE.json`.
4. Verify that no other stage is currently IN_PROGRESS.
5. Execute ONLY the active current stage.
6. Record checkpoints via `node tools/profea-closure/controller.mjs checkpoint`.
7. Do NOT change stage ID upon failures; fix within current stage.
8. Stop only at permitted terminal statuses (PASSED, FAILED, QUOTA_INTERRUPTED, INTERRUPTED_RECOVERABLE).
9. Update `.profea-closure/RESUME.md`.
