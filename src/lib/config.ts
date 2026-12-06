import { z } from 'zod';

const configSchema = z.object({
  raffleName: z.string().min(1).default('Rifa Solidaria'),
  totalNumbers: z.coerce.number().int().min(2).max(10_000).default(100),
  // Primer número de la rifa: el rango es [startNumber, startNumber + totalNumbers - 1].
  startNumber: z.coerce.number().int().min(0).max(1_000_000).default(1),
  pricePerNumberArs: z.coerce.number().positive().default(1000),
  reservationMinutes: z.coerce.number().int().min(1).max(1440).default(15),
  maxNumbersPerOrder: z.coerce.number().int().min(1).max(1000).default(20),
  // Sin barra final: las URLs se arman concatenando `${appBaseUrl}/ruta`.
  appBaseUrl: z
    .url()
    .transform((url) => url.replace(/\/+$/, ''))
    .optional(),
  adminKey: z.string().min(8).optional(),
  // Código que el dueño le pasa al organizador para el asistente /configurar.
  setupCode: z.string().trim().min(8, 'SETUP_CODE tiene que tener al menos 8 caracteres').optional(),
  mpAccessToken: z.string().min(1).optional(),
  mpPublicKey: z.string().optional(),
  // Con qué API se cobra: "orders" (la nueva) o "legacy" (Preferences y QR
  // Instore, que Mercado Pago va a discontinuar).
  mpPaymentsApi: z.enum(['legacy', 'orders']).default('legacy'),
  mpWebhookSecret: z.string().optional(),
  // Aplicación OAuth del dueño (botón "Conectar con Mercado Pago").
  mpClientId: z.string().optional(),
  mpClientSecret: z.string().optional(),
  // Cifra los tokens de Mercado Pago en la base. Si se cambia, hay que
  // volver a conectar la cuenta.
  encryptionKey: z
    .string()
    .min(32, 'ENCRYPTION_KEY tiene que tener al menos 32 caracteres')
    .optional(),
  mpUserId: z.string().regex(/^\d+$/, 'MP_USER_ID debe ser numérico').optional(),
  mpPosExternalId: z
    .string()
    .regex(/^[A-Za-z0-9]{1,39}$/, 'Solo letras y números, sin espacios ni guiones')
    .default('RIFASOLIDARIA1'),
  databasePath: z.string().default('./data/rifa.db'),
  // Solo para los E2E (API de Mercado Pago simulada). En producción no se define.
  mpApiBaseUrl: z
    .url()
    .transform((url) => url.replace(/\/+$/, ''))
    .default('https://api.mercadopago.com'),
  // Cuántos proxies propios hay delante (Railway: 1; Cloudflare + Railway: 2;
  // `next start` expuesto directo: 0). Define de dónde sale la IP del cliente.
  trustedProxyHops: z.coerce.number().int().min(0).max(5).default(1),
});

export type AppConfig = z.infer<typeof configSchema>;

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cached) return cached;
  const parsed = configSchema.safeParse({
    // Una variable vacía (`RAFFLE_NAME=`) cuenta como no definida.
    raffleName: process.env.RAFFLE_NAME || undefined,
    totalNumbers: process.env.RAFFLE_TOTAL_NUMBERS || undefined,
    startNumber: process.env.RAFFLE_START_NUMBER || undefined,
    pricePerNumberArs: process.env.RAFFLE_PRICE_PER_NUMBER || undefined,
    reservationMinutes: process.env.RESERVATION_MINUTES || undefined,
    maxNumbersPerOrder: process.env.MAX_NUMBERS_PER_ORDER || undefined,
    appBaseUrl: process.env.APP_BASE_URL || undefined,
    adminKey: process.env.ADMIN_KEY || undefined,
    setupCode: process.env.SETUP_CODE || undefined,
    mpAccessToken: process.env.MP_ACCESS_TOKEN || undefined,
    mpPublicKey: process.env.NEXT_PUBLIC_MP_PUBLIC_KEY || undefined,
    mpPaymentsApi: process.env.MP_COBROS_API || undefined,
    mpWebhookSecret: process.env.MP_WEBHOOK_SECRET || undefined,
    mpClientId: process.env.MP_CLIENT_ID || undefined,
    mpClientSecret: process.env.MP_CLIENT_SECRET || undefined,
    encryptionKey: process.env.ENCRYPTION_KEY || undefined,
    mpUserId: process.env.MP_USER_ID || undefined,
    mpPosExternalId: process.env.MP_POS_EXTERNAL_ID || undefined,
    databasePath: process.env.DATABASE_PATH || undefined,
    mpApiBaseUrl: process.env.MP_API_BASE_URL || undefined,
    trustedProxyHops: process.env.TRUSTED_PROXY_HOPS || undefined,
  });
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuración inválida en .env — ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

/** Solo para tests: fuerza a releer las variables de entorno. */
export function resetConfigCache(): void {
  cached = null;
}
