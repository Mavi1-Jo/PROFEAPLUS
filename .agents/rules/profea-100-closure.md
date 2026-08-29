# PROFE A+ FINAL CLOSURE CONTRACT

- Exactly 12 stages exist. Never create Stage 13.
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
