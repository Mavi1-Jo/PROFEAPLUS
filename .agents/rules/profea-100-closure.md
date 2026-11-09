# PROFE A+ FINAL CLOSURE CONTRACT

- Exactly 12 stages exist. Never create Stage 13.
- Master Phases (MASTER_PHASE=0, 1, 2...) are operational cursors of the continuous master execution, not stages, and do not violate the 12 stages rule; Stage 12 certification remains preserved in `.profea-closure/` as historical baseline.
- Continue current stage after failures; never create sub-stages or new versions on failure.
- Preserve completed requirements (regression_invariant = true) unless a concrete regression exists.
- Production is locked and untouched.
- Attachments are ephemeral (never persisted, processed locally, sanitized before AI).
- Never weaken tests to gain PASS.
- Never rewrite observed results.
- Never delete failing tests merely to pass.
- Never convert required checks to allowed cascades after observing failure.
- No background polling or schedule loops.
- Prefer targeted test -> focal suite -> regression -> global suite.
- Persist checkpoint before every destructive or lengthy operation.
- If quota is interrupted, resume from filesystem state usingRESUME.md.
- Ask the owner only for genuine product decisions or external access. Technical implementation choices are the agent's responsibility.
