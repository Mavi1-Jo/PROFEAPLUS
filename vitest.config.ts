import { defineConfig, configDefaults } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    maxWorkers: 8,
    environment: 'node',
    include: [
      'src/**/*.test.{ts,tsx}',
      'tests/architecture/**/*.test.{ts,tsx}',
      'tests/integration/**/*.test.{ts,tsx}',
      'tests/unit/**/*.test.{ts,tsx}',
    ],
    exclude: [
      ...configDefaults.exclude,
      '**/.profea-loop/**',
      'tests/integration/real-db/**',
      'tests/e2e/**',
      'scripts/**',
    ],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  }
});

