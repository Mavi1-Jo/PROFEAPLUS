## 2025-02-12 - Insecure Randomness in dedupeKey Generation
**Vulnerability:** Used `Math.random()` to generate a deduplication key in `createManualTask`.
**Learning:** `Math.random()` is not cryptographically secure and can be predictable, which might allow attackers to guess or collide deduplication keys.
**Prevention:** Always use a cryptographically secure random number generator like `crypto.randomUUID()` when generating unique identifiers, tokens, or deduplication keys.
