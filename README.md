# Rifa Solidaria 🎟️

Sitio web para vender números de una rifa con pago por **código QR de Mercado
Pago** (Argentina). Sin registro: el comprador elige sus números en una grilla,
deja nombre y contacto, escanea el QR y ve la confirmación del pago en vivo.

> **¿Organizás la rifa?** Andá directo a la [Guía para el organizador](#-guía-para-el-organizador).
>
> La especificación técnica está en [SPEC.md](./SPEC.md).

## 📖 Guía para el organizador

> Esta guía es para la persona que organiza la rifa. No hace falta saber nada
> de programación: todo se hace desde el navegador, en el celular o en la
> computadora, en unos 15 minutos.

### Antes de empezar

Necesitás tres cosas:

1. **Una cuenta de Mercado Pago a tu nombre**, con tu identidad validada (DNI
   y selfie). Si ya cobraste alguna vez con Mercado Pago, la tenés. Ahí es
   donde va a entrar todo lo que se recaude.
2. **El link del sitio** (por ejemplo `https://rifa.tudominio.com`).
3. **El código de acceso**: una palabra o número que te pasa quien armó el
   sitio. Sirve una sola vez, para que nadie más pueda configurar tu rifa.

### Paso 1 — Crear tu cuenta del sitio

1. Abrí el link del sitio y agregale `/configurar` al final. Ejemplo:
   `https://rifa.tudominio.com/configurar`.
2. Escribí el **código de acceso** que te pasaron.
3. Elegí el **email** y una **contraseña** con la que vas a entrar a tu panel
   (mínimo 10 caracteres). Anotala en un lugar seguro.
4. Tocá **Siguiente**.

> 💡 Si cerrás la página a mitad de camino, no pasa nada: cuando vuelvas a
> `/configurar` e ingreses con tu email y contraseña, seguís desde donde
> quedaste.

### Paso 2 — Contar cómo es tu rifa

Completá los datos. Mientras escribís, abajo ves cómo va a quedar.

| Campo | Qué poner | Ejemplo |
|---|---|---|
| **Nombre de la rifa** | El título que verá la gente | Rifa Solidaria del Club |
| **¿Para qué es?** | A qué se destina lo recaudado (opcional) | Para arreglar el techo del comedor |
| **Valor de cada número** | Cuánto cuesta un número, en pesos | 1500 |
| **Cantidad de números** | Cuántos números vas a vender | 100 |
| **Número inicial** | El primer número. Casi siempre es 1 | 1 |
| **Número final** | **No lo escribís: se calcula solo.** Con número inicial 1 y 100 números, va del **1 al 100**. Si empezás en 200, va del **200 al 299** | — |
| **Minutos de reserva** | Cuánto tiempo se guarda un número mientras la persona paga. Dejá 15 si no estás seguro | 15 |
| **Máximo por compra** | Cuántos números puede llevar una persona de una vez | 20 |

Vas a ver también la **recaudación máxima** (por ejemplo: "Si vendés todos,
juntás $150.000"). Tocá **Siguiente**.

### Paso 3 — Conectar tu Mercado Pago

1. Tocá el botón azul **Conectar con Mercado Pago**.
2. Se abre la página de Mercado Pago. **Iniciá sesión con TU cuenta**, la
   misma donde querés recibir la plata.
3. Mercado Pago te pregunta si autorizás al sitio a cobrar en tu nombre.
   Tocá **Permitir** (o **Autorizar**).
4. Volvés solo al sitio y ves **✅ Mercado Pago conectado**, con el nombre de
   tu cuenta.

> 🔒 El sitio **nunca** ve tu contraseña de Mercado Pago. Solo recibe un
> permiso para crear cobros que entran directo a tu cuenta. Podés quitarlo
> cuando quieras desde tu panel o desde Mercado Pago (Tu perfil → Seguridad →
> Aplicaciones conectadas).

Tocá **Siguiente**.

### Paso 4 — Revisar y publicar

1. Revisá el resumen: nombre, números, precio y cuenta de Mercado Pago.
2. El sitio hace unas pruebas automáticas. Todo tiene que estar en ✅.
   - Si algo aparece en ❌, leé el mensaje: te dice qué paso revisar (casi
     siempre es volver al Paso 3 y conectar Mercado Pago de nuevo).
3. Tocá **Publicar rifa** 🎉.

Listo: la rifa ya está abierta y entrás a tu **panel**.

### Tu panel

Entrás desde `https://rifa.tudominio.com/admin` con tu email y contraseña.
Ahí podés:

- **Compartir la rifa**: botones para copiar el link o mandarlo por WhatsApp.
- **Ver las ventas**: cuánto se recaudó y qué números vendió cada persona,
  con su nombre y contacto (para avisarle al ganador).
- **Registrar ventas en efectivo o por transferencia**: escribís los
  números (por ejemplo `3, 15, 20-25`) y el nombre del comprador, y quedan
  marcados como vendidos en la página.
- **Cancelar una reserva** que quedó trabada, para liberar esos números.
- **Cambiar los datos de la rifa** (precio, nombre, cantidad de números). Si
  ya vendiste números, no podés achicar la rifa de forma que esos números
  queden afuera.
- **Pausar las ventas** cuando termine la rifa o antes del sorteo.

### ¿Cómo paga la gente?

1. Entra al link, toca los números que quiere y deja su nombre y un email o
   teléfono.
2. Toca **Ir a pagar** y aparece un **código QR**. Lo escanea con la app de su
   banco, Mercado Pago u otra billetera. Si está en el celular, toca **Tocá acá
   para pagar**.
3. Apenas se acredita el pago, ve **¡Pago recibido!** y sus números quedan a
   su nombre. La plata entra directo a tu cuenta de Mercado Pago.

### Preguntas frecuentes

**Un número aparece en amarillo y nadie lo pagó.** Es una reserva: alguien
lo eligió y está pagando. Si no paga, se libera solo a los 15 minutos (o los
que configuraste).

**Me aparece "⚠ Conflicto" en una venta.** La persona pagó cuando su reserva
ya había vencido y alguno de sus números lo compró otra persona. Contactala
para ofrecerle otros números o devolverle la plata desde Mercado Pago. Después
tocá **Cancelar** en esa venta.

**El panel dice "Volvé a conectar Mercado Pago".** El permiso vence cada 6
meses y el sitio lo renueva solo; si alguna vez falla, tocá **Reconectar** y
repetí el Paso 3.

**Olvidé mi contraseña.** Pedile a quien armó el sitio que te la resetee.

**¿Cuánto cobra Mercado Pago?** La comisión habitual de Mercado Pago por
cobros con QR o link. Revisala en tu cuenta (Tu negocio → Costos). El sitio
no cobra nada extra.

---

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
