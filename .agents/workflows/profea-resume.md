# WORKFLOW /profea-resume

1. Read `.profea-closure/RESUME.md` and `.profea-closure/CURRENT_STAGE.json`.
2. Validate filesystem state and clear stale locks via `node tools/profea-closure/controller.mjs resume`.
3. Locate the last completed task.
4. Resume execution from the next task of the SAME stage.
5. Do NOT restart from task 1, do NOT create a new stage, do NOT re-plan the project, do NOT rewrite passed evidence.
