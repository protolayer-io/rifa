import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Los tests con archivos, scrypt y procesos hijos tardan más de 5 s en
    // los runners de GitHub cuando corren con cobertura.
    testTimeout: 20_000,
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts'],
      exclude: ['src/lib/db.ts', 'src/lib/mercadopago.ts', 'src/lib/api.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80 },
    },
  },
});
