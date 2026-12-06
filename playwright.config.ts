import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const MOCK_MP_PORT = 3199;
/** `npm run docs:capturas`: regenera las capturas del README (docs/img). */
const TAKE_SCREENSHOTS = Boolean(process.env.CAPTURAS);

const OAUTH_SITE_ENV = (port: number) => ({
  APP_BASE_URL: `http://localhost:${port}`,
  MP_CLIENT_ID: '1234567',
  MP_CLIENT_SECRET: 'secreto-e2e',
  ENCRYPTION_KEY: 'clave-de-cifrado-e2e-0123456789abcdef',
  MP_API_BASE_URL: `http://localhost:${MOCK_MP_PORT}`,
});
export const SETUP_CODE = 'codigo-e2e-1234';

// Base nueva en cada corrida: los recorridos arrancan desde un sitio vacío.
function freshDatabase(): string {
  return join(mkdtempSync(join(tmpdir(), 'rifa-e2e-')), 'rifa.db');
}

/** Variables vacías que pisan un .env local: sitio nuevo, sin rifa ni Mercado Pago. */
const CLEAN_ENV = {
  SETUP_CODE,
  ADMIN_KEY: 'clave-admin-e2e-larga-123456',
  RAFFLE_NAME: '',
  RAFFLE_TOTAL_NUMBERS: '',
  RAFFLE_START_NUMBER: '',
  RAFFLE_PRICE_PER_NUMBER: '',
  MP_ACCESS_TOKEN: '',
  MP_CLIENT_ID: '',
  MP_CLIENT_SECRET: '',
  ENCRYPTION_KEY: '',
  APP_BASE_URL: '',
};

function site(port: number, env: Record<string, string>) {
  return {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ...CLEAN_ENV, DATABASE_PATH: freshDatabase(), ...env },
  };
}

/** E2E contra el build de producción (`npm run build` antes). */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { trace: 'retain-on-failure', locale: 'es-AR', ...devices['Pixel 7'] },
  projects: [
    {
      // Sitio sin la aplicación OAuth: pasos 1 a 3 y sus avisos.
      name: 'asistente',
      testMatch: 'asistente.spec.ts',
      use: { baseURL: 'http://localhost:3100' },
    },
    {
      // Sitio con la aplicación OAuth y Mercado Pago simulado: de punta a punta.
      name: 'recorrido-completo',
      testMatch: 'recorrido-completo.spec.ts',
      use: { baseURL: 'http://localhost:3101' },
    },
    ...(TAKE_SCREENSHOTS
      ? [{ name: 'capturas', testMatch: 'capturas.spec.ts', use: { baseURL: 'http://localhost:3102' } }]
      : []),
  ],
  webServer: [
    {
      command: 'node e2e/mock-mercadopago.mjs',
      url: `http://localhost:${MOCK_MP_PORT}/health`,
      reuseExistingServer: false,
      env: { MOCK_MP_PORT: String(MOCK_MP_PORT) },
    },
    // Sin aplicación OAuth: el organizador carga sus credenciales.
    site(3100, { MP_API_BASE_URL: `http://localhost:${MOCK_MP_PORT}` }),
    // Cobra con la API de Orders (3100 sigue con la API vieja).
    site(3101, { ...OAUTH_SITE_ENV(3101), MP_COBROS_API: 'orders' }),
    ...(TAKE_SCREENSHOTS ? [site(3102, OAUTH_SITE_ENV(3102))] : []),
  ],
});
