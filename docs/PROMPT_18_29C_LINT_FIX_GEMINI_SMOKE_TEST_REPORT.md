# PROMPT 18.29C — Minimal lint fix Gemini smoke test sin Gemini real

## 1. Objetivo
Corregir el error de lint (`@typescript-eslint/no-explicit-any`) detectado en el hito 18.29B en el archivo `scripts/ai/gemini-manual-smoke.test.ts`, sin modificar comportamiento, sin tocar código productivo ni usar Gemini real.

## 2. Estado base
- Rama: `release/pilot-candidate-18-7`
- Commit inicial: `6640a688631332196e62634411e105df36511a4e`

## 3. Error detectado en 18.29B
```
C:\Users\<developer>\Desktop\PROFEAPLUS\PROFEAPLUS\scripts\ai\gemini-manual-smoke.test.ts
  28:19  error  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any
```

## 4. Archivo corregido
- `scripts/ai/gemini-manual-smoke.test.ts`

## 5. Cambio aplicado
Se reemplazó `catch (error: any)` por:
```typescript
  } catch (error: unknown) {
    const e = error as { status?: number; stdout?: Buffer | string; stderr?: Buffer | string };
    return { status: e.status ?? 1, output: e.stdout ? e.stdout.toString() : "", stderr: e.stderr ? e.stderr.toString() : "" };
  }
```
Esto resuelve el lint de `any` explícito y maneja el casteo a los tipos compatibles con los errores devueltos por `execSync`. No cambia el comportamiento.

## 6. Validación lint
`npm run lint` ejecutado. Exit code: 0.

## 7. Tests ejecutados
Se ejecutaron satisfactoriamente:
- `gemini-manual-smoke.test.ts`
- `gemini-real-adapter.test.ts`
- `provider-readiness-checklist.test.ts`
- `provider-execution-log.test.ts`
- `npx tsc --noEmit`
- `npm run build`

## 8. Seguridad
- No se ejecutó Gemini real.
- No se usó API key (ni real ni simulada).
- No hay API key explícita en el código ni git.
- No se filtraron secretos.

## 9. Qué NO se ejecutó
- `scripts/ai/gemini-manual-smoke.ts --mode real`

## 10. Qué NO se modificó
- `scripts/ai/gemini-manual-smoke.ts`
- `src/*`
- `app/*`
- `components/*`
- `supabase/*`
- `package.json` y lockfiles

## 11. Estado consolidado de 18.29
- 18.29 sigue aprobado SOLO COMO FAIL-SAFE.
- API key temporal válida: NO USADA.
- Dummy key usada: SÍ (en 18.29 original).
- Error en reintento real: `adapter_not_configured`.
- Readiness: `hold`.
- Reason: `real_retry_failed_safe`.
- `allowedForProductIntegration`: `false`.

## 12. Próximo paso recomendado
18.30 — Gemini real retry failure analysis sin código productivo.
