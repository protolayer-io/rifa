# Rifa Solidaria 🎟️

Sitio web para vender números de una rifa con pago por **código QR de Mercado
Pago** (Argentina). Sin registro: el comprador elige sus números en una grilla,
deja nombre y contacto, escanea el QR y ve la confirmación del pago en vivo.

> La especificación completa está en [SPEC.md](./SPEC.md).

## Características

- Grilla de números configurable: cantidad (100, 1000 o los que quieras) y
  número inicial (ej. 200 → rango 200-299 con 100 números). La configuración
  se guarda en la base; las variables `RAFFLE_*` solo sirven como valores
  iniciales para deploys existentes. Mientras la rifa no esté publicada, la
  página muestra "La rifa está en preparación".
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

El organizador conecta **su propia cuenta** con el botón "Conectar con Mercado
Pago" del asistente (OAuth): los cobros entran directo a su cuenta y nadie
copia credenciales. Para eso, el dueño del sitio crea **una sola vez** una
aplicación:

1. Entrá a [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app)
   y creá una aplicación (tipo *Pagos online*, solución *Checkout Pro*).
2. En **Detalles de la aplicación**:
   - **URL de redirección:** `https://TU-DOMINIO/api/mercadopago/oauth/callback`
     (tiene que coincidir exactamente con `APP_BASE_URL`);
   - activá **PKCE**;
   - pedí los permisos `offline_access`, `read` y `write` (sin `offline_access`
     el permiso no se puede renovar y vence a los 180 días).
3. Copiá el **Client ID** (número de la aplicación) en `MP_CLIENT_ID` y el
   **Client Secret** en `MP_CLIENT_SECRET`.
4. Generá `ENCRYPTION_KEY` con `openssl rand -base64 32`: cifra los tokens de
   la cuenta conectada en la base. Si la cambiás, hay que volver a conectar.
5. En la sección **Webhooks** de la aplicación configurá la URL
   `https://TU-DOMINIO/api/webhooks/mercadopago` para el evento **Pagos**, y
   copiá la **clave secreta** generada en `MP_WEBHOOK_SECRET`.

El token de la cuenta conectada dura 180 días. El sitio lo renueva solo una
vez por día cuando le faltan menos de 30; si falla, el panel pide volver a
conectar.

**Deploys anteriores al asistente:** si definís `MP_ACCESS_TOKEN`, el sitio
cobra con ese token mientras no haya una cuenta conectada (el paso 3 del
asistente se marca como hecho).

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

Necesita un proceso Node persistente con disco, porque usa SQLite en
`DATABASE_PATH`. No sirve hosting estático (GitHub Pages) ni serverless puro:
el sitio recibe los avisos de pago de Mercado Pago y guarda las ventas. La
opción documentada es **Railway**.

### Railway, paso a paso

1. **Crear el servicio.** En [railway.com](https://railway.com): *New Project →
   Deploy from GitHub repo* → elegí este repositorio. Railway detecta Next.js
   y usa `npm run build` y `npm start`.
2. **Agregar el volumen (imprescindible).** En el servicio, clic derecho →
   *Attach volume* (o `Ctrl/Cmd + K` → "volume"), con mount path **`/data`**.
   Sin volumen, cada deploy borra la base y **se pierden todas las ventas**.
3. **Variables** (*Variables* del servicio):

   | Variable | Valor |
   |---|---|
   | `DATABASE_PATH` | `/data/rifa.db` (dentro del volumen) |
   | `APP_BASE_URL` | La URL pública, ej. `https://rifa.tudominio.com` |
   | `SETUP_CODE` | Código para que el organizador cree su cuenta en `/configurar`: `openssl rand -base64 12` |
   | `ADMIN_KEY` | Clave de emergencia del dueño: `openssl rand -base64 32` |
   | `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `ENCRYPTION_KEY`, `MP_WEBHOOK_SECRET` | Ver [Credenciales de Mercado Pago](#credenciales-de-mercado-pago) |
   | `TRUSTED_PROXY_HOPS` | `1` (el proxy de Railway). `2` si además ponés Cloudflare delante |
   | `RAFFLE_*`, `RESERVATION_MINUTES`, `MAX_NUMBERS_PER_ORDER` | Datos de la rifa (ver `.env.example`) |

4. **Health check y reinicios** (*Settings → Deploy*): *Healthcheck Path* =
   `/api/health`; *Restart Policy* = *On Failure*.
5. **Dominio propio** (*Settings → Networking → Custom Domain*): escribí tu
   dominio (ej. `rifa.tudominio.com`). Railway te muestra un registro **CNAME**
   (y a veces un **TXT** de verificación): cargalos en el DNS de tu proveedor
   de dominio. El certificado HTTPS se genera solo. Después actualizá
   `APP_BASE_URL` y la URL del webhook en Mercado Pago con el dominio nuevo.
6. **Verificar.** Pedí `GET /api/health` con la clave de admin:

   ```bash
   curl -H "Authorization: Bearer $ADMIN_KEY" https://rifa.tudominio.com/api/health
   ```

   `storageWarning` tiene que ser `null`. Si dice que la base está fuera del
   volumen, revisá los pasos 2 y 3; el mismo aviso aparece en los logs al
   arrancar.

**A tener en cuenta:**

- **Una sola réplica.** Railway no permite réplicas en servicios con volumen,
  y SQLite tampoco las admite. Para una rifa sobra.
- **Unos segundos sin servicio en cada deploy.** Con volumen, Railway detiene
  la versión anterior antes de arrancar la nueva para no corromper la base.
  Evitá deployar en el momento de más ventas.
- **Config as code.** No hay `railway.json` a propósito: Railway lo marcó como
  obsoleto (deja de leerse el 2027-01-01) y su reemplazo (`.railway/railway.ts`)
  se aplica a mano con `railway config apply`. Los ajustes de arriba se hacen
  una sola vez desde el panel.

### Otro servidor (VPS)

```bash
npm ci
npm run build
DATABASE_PATH=/var/lib/rifa/rifa.db npm start   # respeta PORT si lo definís
```

Usá un gestor de procesos (`pm2`, systemd) y un proxy con HTTPS delante
(`TRUSTED_PROXY_HOPS=1`).

## Panel de administración

`https://TU-DOMINIO/admin` — el organizador entra con su **email y
contraseña** (`/admin/login`). Vas a ver vendidos/reservados/recaudado y todas
las órdenes con su comprador y contacto (lo que necesitás para hacer el
sorteo). Desde ahí también se puede cancelar una orden pendiente para liberar
sus números y **registrar ventas manuales** (efectivo o transferencia): elegís
los números, cargás el nombre y quedan marcados como "Vendido" en la grilla.

- **Sesión:** cookie `httpOnly` y `SameSite=Lax` que dura 7 días; "Salir" la
  cierra de verdad (se borra de la base). Los POST del panel verifican que
  vengan del propio sitio (`Origin`).
- **Intentos fallidos:** 10 por IP cada 15 minutos.
- **Clave de emergencia del dueño:** en `/admin/login`, "Soy el dueño del
  sitio" permite entrar con `ADMIN_KEY`. El header
  `Authorization: Bearer <ADMIN_KEY>` sigue sirviendo para `curl` y
  `/api/health`. Si no definís `ADMIN_KEY`, ese acceso queda desactivado.
- **Olvidé mi contraseña:** el dueño la resetea desde el servidor (en Railway,
  con `railway ssh`). Sin contraseña genera una al azar y la muestra:

  ```bash
  npm run admin:reset-password -- organizador@example.com
  ```

  También sirve para crear la cuenta del organizador si todavía no existe.
  Cierra las sesiones abiertas.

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
  tests con cobertura (mínimo 80 % en `src/lib`), build y los E2E
  (`.github/workflows/ci.yml`).
- **E2E:** `npm run build && npm run test:e2e` recorre el asistente en un
  celular emulado (Playwright) contra una base nueva.
- **Cambios en la base:** se agregan como una migración nueva al final de
  `src/lib/migrations.ts`. La versión aplicada se guarda en
  `PRAGMA user_version` y cada migración corre en su propia transacción.
  Nunca edites una migración ya publicada.
