# Rifa Solidaria 🎟️

Sitio web para vender números de una rifa con pago por **código QR de Mercado
Pago** (Argentina). Sin registro: el comprador elige sus números en una grilla,
deja nombre y contacto, escanea el QR y ve la confirmación del pago en vivo.

> La especificación completa está en [SPEC.md](./SPEC.md).

## Características

- Grilla de números configurable vía `.env`: cantidad (100, 1000 o los que
  quieras) y número inicial (`RAFFLE_START_NUMBER`, ej. 200 → rango 200-299
  con 100 números).
- Selección múltiple estilo explorador: clic, `Shift`+clic (rango) y
  `Ctrl`+clic (de a uno). En celulares, cada toque agrega/quita.
- Reserva temporal de números (15 min por defecto) mientras se paga.
- Anti-abuso: cada comprador (misma IP o mismo email/teléfono) puede tener
  como máximo `MAX_NUMBERS_PER_ORDER` números reservados sin pagar, sumando
  todas sus órdenes, y crear hasta 5 órdenes por minuto. La IP se toma de
  `x-forwarded-for` según `TRUSTED_PROXY_HOPS`.
- Pago con **QR interoperable** (lo escanean la app de Mercado Pago y las apps
  de los bancos), con fallback automático a Checkout Pro + botón para pagar
  desde el mismo celular.
- Confirmación en tiempo real: webhook firmado (responde 5xx ante fallos
  transitorios para que Mercado Pago reintente) + polling de respaldo.
- Reconciliación automática: cada 2 minutos el servidor busca en Mercado Pago
  pagos aprobados de órdenes vencidas en la última hora, por si se perdió el
  webhook y el comprador cerró la página.
- Checkout Pro sin medios offline (Rapipago, Pago Fácil, cajeros) y en modo
  binario: el pago se aprueba o rechaza en el momento, nunca con la reserva
  vencida.
- Panel `/admin` protegido con clave: ventas, recaudación, cancelaciones y
  registro de ventas manuales (efectivo/transferencia).
- `GET /api/health`: público devuelve solo `{ status: "ok" }`; con
  `Authorization: Bearer <ADMIN_KEY>` muestra el diagnóstico de la
  configuración del deploy (sin exponer secretos) y el último error del QR.
- Panel y API de admin con límite de 10 intentos fallidos cada 15 minutos por
  IP.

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

### QR interoperable

El QR que se muestra es una trama EMVCo que escanean la app de MP y las de los
bancos. Necesita una caja (POS) en tu cuenta, identificada por
`MP_POS_EXTERNAL_ID` (default `RIFASOLIDARIA1`): se **crea sola** en el primer pago
si no existe, o podés crearla a mano con `npm run setup:qr`. El user id de la
cuenta se detecta automáticamente desde el access token. Si el QR interoperable
falla, el sitio cae solo al QR con el link de Checkout Pro (podés ver el último
error en `GET /api/health` con la clave de admin).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Desarrollo en `http://localhost:3000` |
| `npm run build` / `npm start` | Build y servidor de producción |
| `npm test` | Suite de tests (Vitest) |
| `npm run test:coverage` | Tests con cobertura (umbral 80 % en `src/lib`) |
| `npm run lint` | ESLint |
| `npm run setup:qr` | Crea la sucursal y caja de MP para el QR interoperable (opcional: también se auto-crean) |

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
una orden pendiente para liberar sus números y **registrar ventas manuales**
(efectivo o transferencia): elegís los números, cargás el nombre y quedan
marcados como "Vendido" en la grilla.

## Copias de seguridad

Toda la rifa (órdenes, compradores y números vendidos) vive en un solo archivo
SQLite (`DATABASE_PATH`). Hay dos copias de seguridad:

- **Automática, todos los días:** el servidor guarda una copia en la carpeta
  `backups/` junto a la base (en Railway, `/data/backups/`, dentro del
  volumen) y conserva las últimas 7.
- **Manual, desde el panel:** el botón **⬇ Descargar copia de seguridad** de
  `/admin` baja una copia a tu computadora. Conviene hacerlo antes del sorteo
  y antes de cualquier cambio grande: las copias automáticas viven en el mismo
  volumen que la base, así que no te protegen si se borra el volumen.

Las copias se hacen con la API de backup de SQLite, así que son consistentes
aunque haya ventas en curso.

### Restaurar una copia

1. En Railway, detené el servicio (o poné la rifa en pausa avisando que no se
   puede comprar por unos minutos).
2. Subí el archivo de la copia al volumen y reemplazá la base. Por ejemplo,
   con la CLI de Railway (`railway ssh`) o copiando desde `/data/backups/`:

   ```bash
   cp /data/backups/rifa-2026-12-06T03-00-00Z.db /data/rifa.db
   rm -f /data/rifa.db-wal /data/rifa.db-shm
   ```

   Borrá los archivos `-wal` y `-shm` de la base anterior: si quedan, SQLite
   intenta aplicarlos sobre la copia restaurada.
3. Reiniciá el servicio. Al arrancar se aplican solas las migraciones que
   falten, si la copia es de una versión anterior.

## Desarrollo

- **CI:** cada PR y cada push a `main` corren en GitHub Actions lint, tipos,
  tests con cobertura (mínimo 80 % en `src/lib`) y build
  (`.github/workflows/ci.yml`).
- **Cambios en la base:** se agregan como una migración nueva al final de
  `src/lib/migrations.ts`. La versión aplicada se guarda en
  `PRAGMA user_version` y cada migración corre en su propia transacción.
  Nunca edites una migración ya publicada.
