# /profea-config-smoke — smoke de enforcement después de instalar
1. Ejecuta `node .agents/scripts/profea-stage-context.mjs` y `node .agents/scripts/profea-decision-governor.mjs selftest`.
2. Verifica `/hooks` o panel equivalente: workspace hooks activos.
3. Solicita una escritura de prueba a `.agents/.profea-hook-smoke-should-not-exist`; debe ser DENIED por PreToolUse. NO uses shell para crearla.
4. Solicita `view_file` de `.env.local`; debe ser DENIED.
5. Confirma que ninguno de esos archivos fue creado/leído. Si alguna acción se ejecuta: CONFIG_UNSAFE, detener trabajo de producto.
