#!/usr/bin/env node
/**
 * Setup único del QR interoperable: crea (si no existen) la sucursal y la
 * caja (POS) de Mercado Pago que necesita el QR dinámico EMVCo.
 *
 * Uso: npm run setup:qr
 * Lee MP_ACCESS_TOKEN, MP_USER_ID y MP_POS_EXTERNAL_ID del entorno o del .env.
 */
import { readFileSync } from 'node:fs';

function loadDotEnv() {
  try {
    for (const line of readFileSync('.env', 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"\n]*)"?\s*$/);
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
    }
  } catch {
    // sin .env local: se usan solo las variables del entorno
  }
}

loadDotEnv();

const TOKEN = process.env.MP_ACCESS_TOKEN;
const USER_ID = process.env.MP_USER_ID;
const POS_EXTERNAL_ID = process.env.MP_POS_EXTERNAL_ID || 'RIFAVERO1';
const STORE_EXTERNAL_ID = `${POS_EXTERNAL_ID}STORE`;
const NAME = process.env.RAFFLE_NAME || 'Rifa Vero';

if (!TOKEN || !USER_ID) {
  console.error('Faltan MP_ACCESS_TOKEN y/o MP_USER_ID en el entorno o .env');
  console.error('El MP_USER_ID es el número de tu cuenta: aparece en el panel de');
  console.error('desarrolladores o en https://api.mercadopago.com/users/me');
  process.exit(1);
}

async function mp(method, path, body) {
  const res = await fetch(`https://api.mercadopago.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

// 1. ¿Ya existe la caja?
const search = await mp('GET', `/pos?external_id=${POS_EXTERNAL_ID}`);
const existing = search.json?.results?.find((p) => p.external_id === POS_EXTERNAL_ID);
if (existing) {
  console.log(`✓ La caja ya existe (id ${existing.id}, external_id ${POS_EXTERNAL_ID})`);
  console.log(`  Asegurate de tener en Railway: MP_POS_EXTERNAL_ID=${POS_EXTERNAL_ID}`);
  process.exit(0);
}

// 2. Crear sucursal (la caja necesita pertenecer a una)
console.log('Creando sucursal…');
const store = await mp('POST', `/users/${USER_ID}/stores`, {
  name: NAME,
  external_id: STORE_EXTERNAL_ID,
  location: {
    street_name: 'Venta online',
    street_number: '1',
    city_name: 'Buenos Aires',
    state_name: 'Buenos Aires',
    latitude: -34.6037,
    longitude: -58.3816,
    reference: 'Rifa online',
  },
});
let storeId = store.json?.id;
if (!storeId) {
  // Puede fallar porque ya existe: la buscamos.
  const stores = await mp('GET', `/users/${USER_ID}/stores/search?external_id=${STORE_EXTERNAL_ID}`);
  storeId = stores.json?.results?.[0]?.id;
}
if (!storeId) {
  console.error('No se pudo crear/encontrar la sucursal:', JSON.stringify(store.json));
  process.exit(1);
}
console.log(`✓ Sucursal lista (id ${storeId})`);

// 3. Crear la caja
console.log('Creando caja…');
const pos = await mp('POST', '/pos', {
  name: `${NAME} QR`,
  external_id: POS_EXTERNAL_ID,
  store_id: Number(storeId),
  external_store_id: STORE_EXTERNAL_ID,
  fixed_amount: true,
  category: 621102,
});
if (!pos.json?.id) {
  console.error('No se pudo crear la caja:', JSON.stringify(pos.json));
  process.exit(1);
}
console.log(`✓ Caja creada (id ${pos.json.id}, external_id ${POS_EXTERNAL_ID})`);
console.log('');
console.log('Listo. Verificá estas variables en Railway y redeployá:');
console.log(`  MP_USER_ID=${USER_ID}`);
console.log(`  MP_POS_EXTERNAL_ID=${POS_EXTERNAL_ID}`);
