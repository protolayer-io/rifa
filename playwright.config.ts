import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 3100;
// Base nueva en cada corrida: el recorrido arranca desde un sitio vacío.
const databasePath = join(mkdtempSync(join(tmpdir(), 'rifa-e2e-')), 'rifa.db');

export const SETUP_CODE = 'codigo-e2e-1234';

/** E2E contra el build de producción (`npm run build` antes). */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    locale: 'es-AR',
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_PATH: databasePath,
      SETUP_CODE,
      ADMIN_KEY: 'clave-admin-e2e-larga-123456',
      // Sin variables de la rifa ni de Mercado Pago (pisan un .env local): sitio nuevo.
      RAFFLE_NAME: '',
      RAFFLE_TOTAL_NUMBERS: '',
      RAFFLE_START_NUMBER: '',
      RAFFLE_PRICE_PER_NUMBER: '',
      MP_ACCESS_TOKEN: '',
      APP_BASE_URL: '',
    },
  },
});
