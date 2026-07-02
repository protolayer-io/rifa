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
const POS_EXTERNAL_ID = process.env.MP_POS_EXTERNAL_ID || 'RIFAVERO1';
const STORE_EXTERNAL_ID = `${POS_EXTERNAL_ID}STORE`;
const NAME = process.env.RAFFLE_NAME || 'Rifa Vero';

if (!TOKEN) {
  console.error('Falta MP_ACCESS_TOKEN en el entorno o .env');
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

// 0. El collector debe ser el dueño del token: se detecta solo.
const me = await mp('GET', '/users/me');
const USER_ID = me.json?.id;
if (!USER_ID) {
  console.error('El token no es válido o no se pudo consultar /users/me:', me.status);
  process.exit(1);
}
console.log(`✓ Cuenta detectada: ${me.json.nickname ?? ''} (user id ${USER_ID})`);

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
console.log('Listo. Verificá en Railway que exista (o dejá el default):');
console.log(`  MP_POS_EXTERNAL_ID=${POS_EXTERNAL_ID}`);
console.log('(MP_USER_ID ya no es necesario: la app lo detecta sola del token)');
