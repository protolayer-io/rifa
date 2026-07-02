# Rifa Vero 🎟️

Sitio web para vender números de una rifa con pago por **código QR de Mercado
Pago** (Argentina). Sin registro: el comprador elige sus números en una grilla,
deja nombre y contacto, escanea el QR y ve la confirmación del pago en vivo.

> La especificación completa está en [SPEC.md](./SPEC.md).

## Características

- Grilla de números configurable (100, 1000 o los que quieras) vía `.env`.
- Selección múltiple estilo explorador: clic, `Shift`+clic (rango) y
  `Ctrl`+clic (de a uno). En celulares, cada toque agrega/quita.
- Reserva temporal de números (15 min por defecto) mientras se paga.
- Pago con Checkout Pro de Mercado Pago mostrado como QR + botón para pagar
  desde el mismo celular.
- Confirmación en tiempo real: webhook firmado + polling de respaldo.
- Panel `/admin` protegido con clave: ventas, recaudación y cancelaciones.

## Puesta en marcha

```bash
npm install
cp .env.example .env    # completá tus credenciales
npm run dev             # http://localhost:3000
```

### Credenciales de Mercado Pago

1. Entrá a [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app)
   y creá una aplicación (tipo *Pagos online*, solución *Checkout Pro*).
2. Copiá el **Access Token** y la **Public Key** (usá las credenciales de
   prueba para testear y las de producción para cobrar de verdad).
3. En la sección **Webhooks** de la aplicación configurá la URL
   `https://TU-DOMINIO/api/webhooks/mercadopago` para el evento **Pagos**, y
   copiá la **clave secreta** generada en `MP_WEBHOOK_SECRET`.
4. Completá el `.env` (ver `.env.example`, cada variable está comentada).

Sin URL pública el sitio funciona igual: el estado del pago se detecta por
polling contra la API de Mercado Pago cada pocos segundos.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Desarrollo en `http://localhost:3000` |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm test` | Suite de tests (Vitest) |
| `npm run test:coverage` | Tests con cobertura (umbral 80 % en `src/lib`) |
| `npm run lint` | ESLint |

## Deploy

Necesita un proceso Node persistente con disco (Railway, Fly.io, un VPS con
`pm2`, etc.) porque usa SQLite en `DATABASE_PATH`. No usar serverless puro.

```bash
npm run build
npm start   # respeta PORT si lo definís
```

## Panel de administración

`https://TU-DOMINIO/admin` — ingresá la `ADMIN_KEY` del `.env`. Vas a ver
vendidos/reservados/recaudado y todas las órdenes con su comprador y contacto
(lo que necesitás para hacer el sorteo). Desde ahí también se puede cancelar
una orden pendiente para liberar sus números.
