# KNOWN BLOCKERS

- **`src/lib/ai-safety/memory-safe-context.test.ts`**: Falla porque `buildMemoryAiSafeContext` fue refactorizado previamente para devolver `blocked: true` en lugar de lanzar una excepción, pero el test no fue actualizado para reflejar este cambio. Queda como pendiente para resolución en COMPLETION-01 junto a refactor de dependencias de prueba.
