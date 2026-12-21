import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

// Same suites as the default run, with direct Gemini disabled and the Gateway network edge bridged.
export default mergeConfig(
  base,
  defineConfig({
    test: {
      setupFiles: ['./tests/setup/gateway-only-fetch-bridge.ts'],
    },
  }),
);
