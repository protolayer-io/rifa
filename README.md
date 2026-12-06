# Rifa Solidaria 🎟️

Sitio web para vender números de una rifa con pago por **código QR de Mercado
Pago** (Argentina). Sin registro: el comprador elige sus números en una grilla,
deja nombre y contacto, escanea el QR y ve la confirmación del pago en vivo.

> - **¿Organizás la rifa?** Leé la [guía para el organizador](#guía-para-el-organizador).
> - **¿Instalás el sitio?** Leé la [guía para el dueño del sitio](#guía-para-el-dueño-del-sitio).
> - La especificación técnica está en [SPEC.md](./SPEC.md).

## Guía para el organizador

> Esta guía es para la persona que organiza la rifa. No hace falta saber nada
> de programación: todo se hace desde el navegador, en el celular o en la
> computadora, en unos 15 minutos.

### Antes de empezar

Necesitás tres cosas:

1. **Una cuenta de Mercado Pago a tu nombre**, con tu identidad validada (DNI
   y selfie). Si ya cobraste alguna vez con Mercado Pago, la tenés. Ahí es
   donde va a entrar todo lo que se recaude.
2. **El link del sitio** (por ejemplo `https://rifa.tudominio.com`). Te lo
   pasa quien armó el sitio.
3. **El código de acceso**: una clave que te pasa quien armó el sitio. Sirve
   solo para crear tu cuenta; después ya no sirve, así nadie más puede
   apropiarse de tu rifa.

El asistente tiene 4 pasos. Si cerrás la página a mitad de camino no pasa
nada: entrá a `https://rifa.tudominio.com/admin` con tu email y contraseña y
seguís desde donde quedaste.

### Paso 1 — Crear tu cuenta

<img src="docs/img/01-paso-1-cuenta.png" alt="Paso 1: código de acceso, email y contraseña" width="280" align="right">

1. Abrí el link del sitio y agregale `/configurar` al final. Ejemplo:
   `https://rifa.tudominio.com/configurar`.
2. Escribí el **código de acceso** que te pasaron.
3. Escribí tu **email** y elegí una **contraseña** (10 caracteres o más) para
   entrar a tu panel. Anotala en un lugar seguro.
4. Tocá **Crear cuenta y seguir**.

Si el código está mal, el sitio te avisa: revisalo (mayúsculas incluidas) y
probá de nuevo.

<br clear="right">

### Paso 2 — Contar cómo es tu rifa

<img src="docs/img/02-paso-2-datos.png" alt="Paso 2: datos de la rifa con el número final calculado" width="280" align="right">

Completá los datos. Mientras escribís, abajo ves cómo va a quedar.

| Campo | Qué poner | Ejemplo |
|---|---|---|
| **Nombre de la rifa** | El título que verá la gente | Rifa Solidaria del Club |
| **¿Para qué es?** | A qué se destina lo recaudado (opcional) | Para arreglar el techo del comedor |
| **Valor de cada número** | Cuánto cuesta un número, en pesos. Podés escribir `1500` o `1.500` | 1.500 |
| **Cantidad de números** | Cuántos números vas a vender | 100 |
| **Número inicial** | El primer número. Casi siempre es 1 | 1 |

El **número final se calcula solo**: con número inicial 1 y 100 números, tus
números van **del 1 al 100**; si empezás en 200, **del 200 al 299**. También
ves cuánto juntás si vendés todo.

En **Opciones avanzadas** hay dos datos que podés dejar como están:

- **Minutos de reserva** (15): cuánto tiempo se guarda un número mientras la
  persona paga.
- **Máximo de números por compra** (20): para que nadie se lleve todos de una
  vez.

Tocá **Guardar y seguir**.

<br clear="right">

### Paso 3 — Conectar tu Mercado Pago

<img src="docs/img/03-paso-3-mercadopago.png" alt="Paso 3: botón Conectar con Mercado Pago" width="280" align="right">

Hay dos formas. Si ves el botón azul **Conectar con Mercado Pago**, usalo
(es la más fácil):

1. Tocá el botón azul **Conectar con Mercado Pago**.
2. Se abre Mercado Pago. **Iniciá sesión con TU cuenta**, la misma donde
   querés recibir la plata.
3. Mercado Pago te pregunta si autorizás al sitio. Tocá **Permitir**.
4. Volvés solo al sitio, al último paso.

> 🔒 El sitio **nunca** ve tu contraseña de Mercado Pago. Solo recibe un
> permiso para crear cobros que entran directo a tu cuenta. Podés quitarlo
> cuando quieras desde tu panel (**Desconectar**) o desde Mercado Pago.

**Si no está el botón**, cargá tus credenciales (el sitio te muestra los
mismos pasos):

1. Entrá a [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app)
   con la cuenta donde querés recibir la plata.
2. Tocá **Crear aplicación** y elegí **Checkout Pro**. En **Otros datos**
   dejá el tipo de API en **API de Orders** (la otra opción, "API de
   Preferences", va a ser descontinuada), poné un nombre (por ejemplo "Rifa"),
   aceptá los términos y tocá **Crear aplicación**.
3. Mercado Pago te deja en el ambiente de **Prueba**. Arriba, tocá
   **Producción**.
   > ⚠️ No uses las credenciales de Prueba: también empiezan con `APP_USR-`,
   > pero con ellas no entra plata de verdad.
4. La primera vez te pide **Activar ambiente de producción**: elegí tu sector
   de actuación, poné como sitio web el link de tu rifa, aceptá los términos y
   tocá **Activar**.
5. En **Credenciales de producción**, copiá el **Access Token** (con el botón
   de copiar), pegalo en el sitio y tocá **Guardar y verificar**. El sitio lo prueba con Mercado Pago, te
   muestra tu cuenta y pasa al último paso.

> 💡 En la página de tu aplicación, Mercado Pago muestra "Etapas de
> integración" con tareas como **Creá y configurá una order de pago**,
> **Configurar las notificaciones de pago** o **Salir a producción**.
> **Ignoralas**: son para programadores y la rifa ya las hace sola (crea un
> cobro por cada compra y recibe los avisos de pago). Solo necesitás el
> Access Token.

> 🔑 El Access Token es una clave privada: no se la pases a nadie. El sitio la
> guarda cifrada. Si algún día querés anularla, renovala desde Mercado Pago.

<br clear="right">

### Paso 4 — Revisar y publicar

<img src="docs/img/04-paso-4-publicar.png" alt="Paso 4: resumen y chequeos automáticos" width="280" align="right">

1. Revisá el resumen: nombre, números, precio y tu cuenta de Mercado Pago.
2. El sitio hace unas **pruebas automáticas**:
   - ✅ quiere decir que está todo bien;
   - ❌ te dice qué hacer (casi siempre: volver al paso 3 y conectar Mercado
     Pago de nuevo); mientras haya alguno, no se puede publicar;
   - ⚠️ en "QR para cualquier billetera" no impide publicar: el QR se
     configura solo con la primera compra.
3. Tocá **Publicar rifa 🎉**.

Listo: la rifa ya está abierta y entrás a tu **panel**.

<br clear="right">

### Tu panel

<img src="docs/img/05-panel.png" alt="Panel: rifa publicada, ventas y link para compartir" width="280" align="right">

Entrás desde `https://rifa.tudominio.com/admin` con tu email y contraseña.
Ahí podés:

- **Compartir la rifa:** botones **Copiar link** y **Compartir por WhatsApp**.
- **Ver las ventas:** cuánto se recaudó y qué números compró cada persona,
  con su nombre y contacto (para avisarle al ganador).
- **Registrar ventas en efectivo o por transferencia:** escribís los números
  (por ejemplo `3, 15, 20-25`) y el nombre del comprador, y quedan marcados
  como vendidos en la página.
- **Cancelar una reserva** que quedó trabada, para liberar esos números.
- **Cambiar los datos de la rifa** (precio, nombre, cantidad de números). Si
  ya vendiste números, no podés achicar la rifa de forma que esos números
  queden afuera. Cambiar el precio no afecta lo que ya se vendió.
- **Pausar las ventas** (por ejemplo, antes del sorteo) y **reanudarlas**.
- **Mercado Pago:** ver qué cuenta está conectada, **Reconectar** o
  **Desconectar**.
- **Cambiar tu contraseña.**
- **Subir fotos de la causa** (hasta 4): la primera es la principal y es la que
  aparece al compartir el link. Elegí fotos que la persona esté de acuerdo en
  mostrar; el sitio les borra la ubicación y otros datos ocultos.
- **Contar la historia:** para quién es la ayuda (nombre, edad, ciudad), qué
  pasó y una frase destacada. En el texto, una línea en blanco separa
  párrafos, `**así**` queda en negrita y con `- ` al principio armás una lista.
- **Publicar novedades** de la causa (texto con el mismo formato que la
  historia y, si querés, una de las fotos). La página muestra las últimas 3
  con "Ver más", y cada una tiene su link para compartir.
- **Meta de recaudación** (opcional): la página muestra "Llevamos $X de $Y"
  con una barra (o solo el porcentaje, si preferís no mostrar montos). Suma
  las ventas, las transferencias confirmadas y las donaciones; al llegar,
  agradece sin cortar las ventas.
- **Premio y sorteo:** qué se sortea, fecha y hora (de Argentina) y cómo se
  sortea. Con "Cerrar las ventas solas a la hora del sorteo" activado, a esa
  hora la página deja de vender. Después del sorteo cargás el **número
  ganador**: la página lo anuncia y el panel te muestra quién lo compró y su
  contacto, que nunca se publica.
- **Otras formas de ayudar:** datos para que te ayuden desde otros países o
  sin Mercado Pago (alias o CBU/CVU, transferencia bancaria, Pago Móvil,
  Zelle, PayPal u otro). La página los muestra agrupados por país, con un
  botón para copiar cada dato. Se publica todo lo que cargues: evitá
  documentos de identidad o datos que no hagan falta para transferir.
- **Donaciones ("Doná lo que quieras"):** la gente puede aportar sin comprar
  números ($2.000, $5.000, $10.000 u otro monto, con nombre o anónima), con el
  mismo QR de Mercado Pago. Suman a lo recaudado, se ven como 💝 Donación en
  las órdenes y se pueden desactivar desde la tarjeta "Ventas".
- **Reservas por transferencia:** con la opción activada (y al menos un medio
  cargado), el carrito ofrece "Pagar por transferencia u otro medio". Los
  números quedan reservados las horas que elijas (24 por defecto) con un
  código de orden; si cargaste un WhatsApp, el comprador te manda el
  comprobante con un toque. En la tabla de órdenes aparecen como **Esperando
  comprobante**: **Confirmar pago** las deja vendidas y **Cancelar** libera los
  números. Si nadie confirma a tiempo, la reserva vence sola.
- **Descargar una copia de seguridad** con todas las ventas. Hacelo antes
  del sorteo.

<br clear="right">

### ¿Cómo compra la gente?

<img src="docs/img/06-pagina-publica.png" alt="Página pública con números elegidos" width="280" align="right">

1. Entra al link, toca los números que quiere y deja su nombre y un email o
   teléfono.
2. Toca **Ir a pagar** y aparece un **código QR**. Lo escanea con la app de su
   banco, Mercado Pago u otra billetera. Si está en el celular, toca **Tocá acá
   para pagar**.

   Si alguna vez Mercado Pago no puede generar ese QR, el sitio muestra uno
   de respaldo que se escanea con la **cámara del celular**: abre la página de
   pago de Mercado Pago. El mismo modal le explica a la persona qué hacer.
3. Apenas se acredita el pago, ve **¡Pago recibido!** y sus números quedan a
   su nombre. La plata entra directo a tu cuenta de Mercado Pago.

<br clear="right">

### Preguntas frecuentes

**Un número aparece en amarillo y nadie lo pagó.** Es una reserva: alguien lo
eligió y está pagando. Si no paga, se libera solo a los 15 minutos (o los que
configuraste).

**Me aparece "⚠ Conflicto" en una venta.** La persona pagó cuando su reserva
ya había vencido y alguno de sus números lo compró otra persona. Contactala
y elegí una de dos:

- **Le das otros números:** primero tocá **Cancelar** en la venta en
  conflicto (cierra el caso y libera los números que tuviera; no le asigna
  números nuevos) y enseguida registrá una **venta manual** a su nombre con
  todos los números que acordaron.
- **Le devolvés la plata:** hacé la devolución desde Mercado Pago y después
  tocá **Cancelar** en esa venta.

**El panel dice "No pudimos renovar el permiso de Mercado Pago".** El permiso
dura 6 meses y el sitio lo renueva solo. Si alguna vez falla, tocá
**Reconectar** y repetí el paso 3.

**Olvidé mi contraseña.** Pedile a quien armó el sitio que te la resetee.

**¿Cuánto cobra Mercado Pago?** La comisión habitual de Mercado Pago por
cobros con QR o link. Revisala en tu cuenta. El sitio no cobra nada extra.

---

## Guía para el dueño del sitio

> Para quien instala el sitio y se lo entrega al organizador. Es un sitio
> **Next.js con base de datos**: necesita un servidor (no sirve GitHub Pages
> ni hosting estático), porque recibe los avisos de pago de Mercado Pago y
> guarda las ventas.

En orden:

1. **Deploy en Railway** con volumen en `/data` y dominio propio:
   [Railway, paso a paso](#railway-paso-a-paso).
2. **Aplicación de Mercado Pago** (OAuth y webhooks), una sola vez:
   [Credenciales de Mercado Pago](#credenciales-de-mercado-pago).
3. **Variables de entorno:** la tabla del paso 3 de Railway. Las claves se
   generan con `openssl rand -base64 32` (`ADMIN_KEY`, `ENCRYPTION_KEY`) y
   `openssl rand -base64 12` (`SETUP_CODE`).
4. **Verificar:** `GET /api/health` con la clave de admin (`storageWarning` en
   `null` y `hasOAuthApp` en `true`).
5. **Entregar al organizador** el link `https://TU-DOMINIO/configurar` y el
   `SETUP_CODE`, junto con la [guía para el organizador](#guía-para-el-organizador).
6. **Después:**
   - si olvida la contraseña: `npm run admin:reset-password -- <email>`
     ([Panel de administración](#panel-de-administración));
   - copias de seguridad y cómo restaurarlas: [Copias de seguridad](#copias-de-seguridad).

Las capturas de la guía se regeneran con
`npm run build && npm run docs:capturas` (Playwright, en un celular emulado).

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

Con la base vacía, el sitio pide configurar la rifa: entrá a
`http://localhost:3000/configurar` con el `SETUP_CODE` de tu `.env`.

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
4. (Recomendado) Generá `ENCRYPTION_KEY` con `openssl rand -base64 32`: cifra
   los tokens de la cuenta conectada en la base. Si no la definís, el sitio
   genera una y la guarda junto a la base (`.rifa-encryption-key`, en el
   volumen). Con la variable, una copia de la base se puede restaurar en otro
   servidor sin volver a conectar Mercado Pago. Si la clave cambia, hay que
   volver a conectar.

Sin esta aplicación el sitio funciona igual: el organizador carga su propio
**Access Token** en el paso 3 (no hace falta `MP_CLIENT_ID` ni
`MP_CLIENT_SECRET`). La aplicación solo agrega el botón "Conectar".
5. En la sección **Webhooks** de la aplicación configurá la URL
   `https://TU-DOMINIO/api/webhooks/mercadopago` para el evento **Pagos**, y
   copiá la **clave secreta** generada en `MP_WEBHOOK_SECRET`.

**Renovación:**

- **Cuenta conectada con el botón (OAuth):** el permiso dura 180 días. El
  sitio lo revisa una vez por día y lo renueva solo cuando le faltan menos
  de 30; si falla, el panel pide volver a conectar.
- **Cuenta conectada con el Access Token (credenciales propias):** no se
  renueva automáticamente porque no vence. Sigue funcionando hasta que el
  organizador renueve o borre esas credenciales en Mercado Pago; en ese caso
  tiene que pegar el token nuevo en el panel (Mercado Pago → Cambiar las
  credenciales).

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

### API de Orders (`MP_COBROS_API`)

Mercado Pago va a discontinuar las dos APIs con las que cobra el sitio por
defecto (Preferences y el QR Instore). Con la variable `MP_COBROS_API=orders`
los cobros usan la **API de Orders**, que las reemplaza. El comprador ve lo
mismo: QR, botón para pagar y confirmación en vivo. Para pasarte:

1. En Railway, agregá la variable `MP_COBROS_API` con el valor `orders` y
   redeployá.
2. Hacé una compra chica de prueba: pagá el QR desde la app de tu banco o de
   otra billetera y fijate que la página diga "¡Pago recibido!".
3. Opcional, para que la confirmación sea instantánea: en tu aplicación de
   Mercado Pago, en **Webhooks**, cargá la URL
   `https://TU-DOMINIO/api/webhooks/mercadopago` con el evento **Order**. Sin
   esto el pago se confirma igual en pocos segundos (el sitio le pregunta a
   Mercado Pago).

Las compras que quedaron pendientes de antes del cambio se siguen
confirmando normalmente. Si algo falla, volvé a `legacy` borrando la variable.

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
   | `RAFFLE_*`, `MP_ACCESS_TOKEN` | **No las definas en un sitio nuevo**: los datos de la rifa y Mercado Pago los carga el organizador en el asistente. Solo sirven para deploys anteriores al asistente. |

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

**Las fotos de la causa no van en la copia:** se guardan aparte, en la carpeta
`uploads/` junto a la base (en Railway, `/data/uploads/`, dentro del
volumen). Si restaurás una copia en otro servidor, las fotos no aparecen hasta
que las vuelvas a subir desde el panel (o copies esa carpeta).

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
