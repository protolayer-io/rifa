# Rifa Solidaria — Especificación

## 1. Resumen

**Rifa Solidaria** es un sitio web de una sola página para vender números de una rifa
(típicamente de 100 o de 1000 números). No requiere registro: el comprador ve una
grilla con los números, selecciona uno o varios, ingresa su nombre y contacto, y
paga escaneando un código QR (interoperable: lo leen la app de Mercado Pago y
las apps de los bancos). El sistema confirma el pago en pantalla en tiempo real.

Lo configura el organizador sin saber programar, con un **asistente en
`/configurar`** (cuenta → datos de la rifa → conectar Mercado Pago con OAuth →
revisar y publicar). Después lo gestiona desde un **panel `/admin`** con email y
contraseña: ventas y estados de pago, ventas manuales (efectivo/transferencia),
cancelar órdenes, editar la rifa, pausar las ventas, compartir el link y
reconectar Mercado Pago.

## 2. Stack

| Capa | Elección | Motivo |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Frontend + API en un solo deployable; SSR para carga rápida |
| Estilos | Tailwind CSS 4 | UI prolija y moderna con esfuerzo mínimo |
| Base de datos | SQLite (`better-sqlite3`) | Cero infraestructura, transacciones síncronas atómicas — ideal para la concurrencia de una rifa |
| Pagos | API de Mercado Pago (Instore/QR) + SDK oficial `mercadopago` (v3) | QR interoperable EMVCo como vía principal; Checkout Pro (`init_point`) como fallback y botón de pago |
| QR | `qrcode` (npm) | El `qr_data` EMVCo (o el `init_point` de fallback) se renderiza como QR en el cliente |
| Tests | Vitest + Playwright | Unit/integración de la lógica y rutas; E2E del asistente y del recorrido completo contra un Mercado Pago simulado |

**Requisito de deploy:** proceso Node persistente con disco (Railway con un
volumen en `/data` es el camino documentado; también VPS, Fly.io, etc.). No serverless puro: SQLite necesita disco persistente y la URL
pública se usa para recibir webhooks.

## 3. Integración con Mercado Pago (Argentina)

### 3.1 Modalidad: QR interoperable (Instore dinámico) con fallback a Checkout Pro

Al crear una orden el backend genera **dos** medios de pago:

1. **QR interoperable EMVCo** (vía principal): una orden "Instore" dinámica
   (`POST /instore/orders/qr/seller/collectors/{collector}/pos/{pos}/qrs`) con
   `external_reference` = id de la orden local, monto total, `expiration_date`
   alineada con la reserva y `notification_url`. La respuesta trae `qr_data`
   (trama EMVCo) que escanean nativamente la app de Mercado Pago **y las apps
   de los bancos** (QR interoperable argentino).
   - El *collector id* se detecta automáticamente vía `GET /users/me` con el
     access token (MP exige que collector y caller coincidan), así que no hace
     falta configurar el user id a mano.
   - La caja (POS con `external_id` = `MP_POS_EXTERNAL_ID`) y su sucursal se
     **auto-crean** la primera vez que MP responde "Point of sale not found".
     También se pueden crear a mano con `npm run setup:qr`
     (`scripts/setup-mp-pos.mjs`).
   - Si esta vía falla, el error queda visible en `GET /api/health` (con la clave de admin)
     (`lastQrError`) para diagnóstico, y el modal usa el fallback.
2. **Preferencia de Checkout Pro** (fallback + botón de pago): se crea siempre
   (`POST /checkout/preferences` vía SDK) con:
   - `items`: un ítem "Rifa Solidaria — números X, Y, Z" con `unit_price` = precio ×
     cantidad, `currency_id: "ARS"`.
   - `external_reference`: el `id` de la orden local (UUID) — es la clave que
     une el pago con la orden.
   - `notification_url`: `{APP_BASE_URL}/api/webhooks/mercadopago`.
   - `expires: true` + `expiration_date_to`: ahora + 15 min (coincide con la
     reserva de los números).
   - `back_urls`: vuelven al sitio con el resultado.

El frontend renderiza como QR el `qr_data` EMVCo si está disponible (o el
`init_point` de la preferencia si no), y muestra además el `init_point` como
**botón de pago** para quien navega desde el mismo celular y no puede escanear
su propia pantalla. El comprador paga con cualquier medio (dinero en cuenta,
tarjetas, etc.).

### 3.2 Confirmación del pago (doble vía)

- **Webhook** (instantáneo): MP hace `POST /api/webhooks/mercadopago` con
  `type=payment` y `data.id`. Se valida la firma del header `x-signature`
  (HMAC-SHA256 con `MP_WEBHOOK_SECRET` sobre el template
  `id:{data.id};request-id:{x-request-id};ts:{ts};`). Luego se consulta el pago
  a la API (`GET /v1/payments/{id}`) — nunca se confía en el body — y si está
  `approved` se marca la orden como pagada.
- **Polling** (respaldo): mientras espera, el frontend consulta
  `GET /api/orders/{id}/status` cada 4 s. Si la orden sigue pendiente, el
  backend busca pagos por `external_reference` en la API de MP. Esto cubre
  entornos sin webhook (desarrollo local) y demoras de notificación.

### 3.3 Conexión de la cuenta: OAuth ("Conectar con Mercado Pago")

El dueño del sitio crea **una** aplicación en
[Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app) con
redirect URI `{APP_BASE_URL}/api/mercadopago/oauth/callback`. El organizador
conecta su propia cuenta desde el asistente o el panel:

1. `GET /api/mercadopago/oauth/start` genera `state` y PKCE (S256), los guarda
   en una cookie httpOnly de 10 minutos y redirige a
   `https://auth.mercadopago.com/authorization`.
2. Mercado Pago vuelve a `/api/mercadopago/oauth/callback?code&state`. Se
   valida el `state`, se canjea el código (`POST /oauth/token`, un solo uso,
   10 minutos) y se lee el perfil (`/users/me`).
3. `access_token` y `refresh_token` se guardan **cifrados** (AES-256-GCM con
   `ENCRYPTION_KEY`) en `mp_accounts`. El token dura 180 días; un proceso
   diario lo renueva 30 días antes de vencer (el refresh token rota). Si la
   renovación falla, el panel pide reconectar.
4. "Desconectar" borra la cuenta y pausa las ventas.

**Alternativa sin aplicación OAuth:** el organizador pega el Access Token de
su propia aplicación (`POST /api/mercadopago/credentials`). Se verifica con
`/users/me` y se guarda cifrado con `source = 'manual'`; no vence ni se
renueva. `ENCRYPTION_KEY` es opcional: si falta, se genera una clave en
`.rifa-encryption-key` junto a la base.

El token activo es el de la cuenta conectada; si no hay ninguna, se usa
`MP_ACCESS_TOKEN` (deploys anteriores al asistente).

### 3.4 Variables de Mercado Pago

| Variable | Qué es | Dónde se usa |
|---|---|---|
| `MP_CLIENT_ID`, `MP_CLIENT_SECRET` | Credenciales de la aplicación OAuth | Botón "Conectar con Mercado Pago" |
| `ENCRYPTION_KEY` | Clave (≥32 caracteres) para cifrar los tokens en la base; opcional (si falta se genera junto a la base) | Guardar la cuenta conectada |
| `MP_ACCESS_TOKEN` | Credencial privada (`APP_USR-…`), opcional | Solo si no se usa OAuth (deploys anteriores) |
| `NEXT_PUBLIC_MP_PUBLIC_KEY` | Credencial pública | Reservada para futuros widgets del SDK JS (no imprescindible en este flujo) |
| `MP_WEBHOOK_SECRET` | Clave secreta de webhooks (se genera al configurar la URL de notificaciones en el panel) | Validar `x-signature` |
| `MP_POS_EXTERNAL_ID` | Identificador de la caja (POS) del QR interoperable (default `RIFASOLIDARIA1`) | Crear/reusar la caja del QR Instore |
| `MP_COBROS_API` | `legacy` (default: Preferences + QR Instore) u `orders` (API de Orders) | Con qué API se crean y consultan los cobros (ver 3.5) |

El *user id* de la cuenta (collector) **no** se configura: se detecta solo a
partir del access token vía `GET /users/me`.

Para probar: usar las credenciales de prueba de la aplicación y cuentas de
prueba comprador/vendedor que provee MP.

### 3.5 API de Orders (`MP_COBROS_API=orders`)

Mercado Pago marcó Preferences como *legacy* y el QR Instore como
*deprecated*. Con `MP_COBROS_API=orders` los cobros usan la API de Orders
(`src/lib/mp-orders.ts`, `src/lib/checkout.ts`), con `fetch` contra
`MP_API_BASE_URL` (así los E2E cobran contra la API simulada):

- **Link** ("Tocá acá para pagar"): `POST /v1/orders` con `type: "online"`,
  `processing_mode: "manual"`, `capture_mode: "automatic_async"`,
  `total_amount` como texto, `external_reference` = id local,
  `expiration_time` = duración ISO 8601 hasta el vencimiento de la reserva
  (minutos hacia abajo) y `config.online` con las URLs de vuelta. La URL de
  pago es `checkout_url`.
- **QR interoperable**: `POST /v1/orders` con `type: "qr"`,
  `config.qr.external_pos_id` = `MP_POS_EXTERNAL_ID`, `mode: "dynamic"`; la
  trama viene en `type_response.qr_data`. Si la caja no existe, se crea y se
  reintenta una vez. Si el QR falla, se muestra el link.
- Cada pedido lleva `X-Idempotency-Key` derivada del id local.
- Los ids de las órdenes de Mercado Pago se guardan en `orders.mp_order_ids`.
- **Confirmación**: webhook con `type: "order"` (se consulta
  `GET /v1/orders/{id}`; una orden `processed` es un pago aprobado, con
  `total_paid_amount` comparado contra el total local), polling y
  reconciliación consultando cada orden guardada.
- **Transición**: las órdenes sin `mp_order_ids` (creadas antes del cambio)
  se siguen confirmando con el webhook `payment` y la búsqueda de pagos.
- Con Orders no hay URL de notificación por cobro: el webhook se configura en
  la aplicación de Mercado Pago (evento "Order"). Sin webhook, el pago se
  confirma igual por polling y reconciliación.

## 4. Configuración

Los **datos de la rifa** (nombre, descripción, precio, número inicial,
cantidad, minutos de reserva, máximo por compra) viven en la tabla `settings`
y se cargan desde el asistente o el panel; el número final se calcula
(`inicial + cantidad − 1`). Las variables de entorno son solo del servidor:

```
APP_BASE_URL=https://rifa.midominio.com
DATABASE_PATH=/data/rifa.db       # en Railway, dentro del volumen
SETUP_CODE=...                    # código para crear la cuenta del organizador
ADMIN_KEY=una-clave-larga-secreta # acceso de emergencia del dueño
MP_CLIENT_ID=... MP_CLIENT_SECRET=... ENCRYPTION_KEY=...
MP_WEBHOOK_SECRET=...
MP_POS_EXTERNAL_ID=RIFASOLIDARIA1 # caja del QR interoperable (opcional)
TRUSTED_PROXY_HOPS=1
```

`RAFFLE_*`, `RESERVATION_MINUTES`, `MAX_NUMBERS_PER_ORDER` y
`MP_ACCESS_TOKEN` se aceptan por compatibilidad: si la base no tiene
configuración, se copian una vez y la rifa queda publicada.

La configuración se valida con `zod` al arrancar (las variables vacías cuentan
como no definidas).

## 5. Modelo de datos

```sql
orders (
  id            TEXT PK (UUID),
  buyer_name    TEXT NOT NULL,
  buyer_contact TEXT NOT NULL,          -- email o teléfono
  status        TEXT NOT NULL,          -- pending | paid | expired | cancelled | conflict
  unit_price    INTEGER NOT NULL,       -- centavos ARS
  total_amount  INTEGER NOT NULL,       -- centavos ARS
  mp_preference_id TEXT,
  mp_payment_id    TEXT,
  created_at    TEXT NOT NULL,
  expires_at    TEXT,                   -- reserva
  paid_at       TEXT
)

order_numbers (
  number   INTEGER PRIMARY KEY,         -- PK ⇒ imposible doble venta
  order_id TEXT NOT NULL → orders.id
)
```

- **Reserva:** al crear la orden se insertan sus números en `order_numbers`
  dentro de una transacción; la PK sobre `number` garantiza atomicidad ante
  compras simultáneas.
- **Expiración perezosa:** antes de cada operación relevante se ejecuta un
  sweep que marca `expired` las órdenes `pending` vencidas y libera sus
  números (borra sus filas de `order_numbers`).
- **Estados del número (derivados):** `disponible` (sin fila), `reservado`
  (fila → orden `pending`), `vendido` (fila → orden `paid`).
- **Caso borde `conflict`:** si un pago llega después de expirar la reserva, se
  intenta re-reclamar los números; si alguno ya fue vendido a otro, la orden
  queda `conflict` y se destaca en el admin para devolver el pago manualmente.
  (Muy improbable: la preferencia de MP expira junto con la reserva.)
- **Otras tablas** (migraciones versionadas con `PRAGMA user_version`):
  `settings` (fila única con los datos de la rifa, `setup_completed_at` y
  `published_at`), `admin_users` (email y hash scrypt), `sessions` (solo el
  sha256 del token; `user_id` nulo = acceso con `ADMIN_KEY`) y `mp_accounts`
  (cuenta conectada con tokens cifrados, vencimiento y último error de
  renovación).
- **Ventas manuales:** el admin puede registrar ventas por efectivo o
  transferencia; la orden nace directamente `paid` con
  `mp_payment_id = 'manual'` (el contacto es opcional). En la grilla esos
  números se ven como "Vendido", igual que los pagados por QR.

## 6. API

| Método y ruta | Descripción |
|---|---|
| `GET /api/numbers` | Estado de la grilla: total, precio, números vendidos y reservados |
| `POST /api/orders` | Body `{name, contact, numbers[]}`. Valida, reserva, crea QR interoperable + preferencia MP. Devuelve `{orderId, initPoint, qrData, totalAmountCents, numbers, expiresAt}` (`qrData` puede ser `null` si el QR interoperable falló) |
| `GET /api/orders/{id}/status` | Estado de la orden (con verificación activa contra MP si sigue pendiente) |
| `POST /api/webhooks/mercadopago` | Webhook de MP (firma validada). Siempre responde 200/201 rápido |
| `GET /api/health` | Público: `{ status: "ok" }`. Con `Authorization: Bearer <ADMIN_KEY>`: diagnóstico de deploy (variables presentes sin exponer valores, commit, último error del QR, publicada, Mercado Pago, aviso de almacenamiento) |
| `POST /api/setup/account` | Crea la cuenta del organizador con `SETUP_CODE` (una sola cuenta; límite de intentos por IP) |
| `POST /api/setup/checks` · `POST /api/setup/publish` | Chequeos automáticos (Mercado Pago, cobro de prueba, QR, sitio) y publicación |
| `GET /api/mercadopago/oauth/start` · `GET …/callback` · `POST /api/mercadopago/disconnect` | Conexión OAuth de Mercado Pago (ver 3.3) |
| `POST /api/admin/login` · `POST /api/admin/logout` | Sesión por cookie httpOnly (email+contraseña, o `ADMIN_KEY`) |
| `GET/PUT /api/admin/settings` | Datos de la rifa (409 si achicar el rango deja afuera números vendidos o reservados) |
| `POST /api/admin/publish` | Pausar o reanudar las ventas (`{published}`); reanudar exige Mercado Pago |
| `POST /api/admin/password` | Cambiar la contraseña (pide la actual; cierra las demás sesiones) |
| `GET /api/admin/backup` | Descarga una copia de la base |
| `GET /api/admin/orders` | Lista completa de órdenes con números |
| `POST /api/admin/orders/{id}/cancel` | Cancela una orden pendiente/conflictiva y libera sus números (misma auth) |
| `POST /api/admin/orders/manual` | Registra una venta manual (efectivo/transferencia): la orden nace pagada. Body `{name, contact?, numbers[]}` (misma auth) |

Las rutas `/api/admin/*` aceptan la cookie de sesión o
`Authorization: Bearer {ADMIN_KEY}`. Mientras la rifa no está publicada,
`/api/numbers` y `POST /api/orders` responden 503.

Todas las respuestas usan el sobre `{ok, data, error}`. Validación de entrada
con `zod` en cada endpoint.

## 7. UI / UX

Estética: colores claros, blanco + degradado suave (violeta→rosa estilo
Mercado-Pago-friendly), tipografía Geist, bordes redondeados, microanimaciones.

### 7.1 Página principal `/`

1. **Header**: título "Rifa Solidaria" con degradado, subtítulo, precio por número
   y barra de progreso de vendidos.
2. **Instrucciones amigables** (3 pasos ilustrados) + tip visible con teclas
   `Shift` y `Ctrl` estilizadas como `<kbd>`. En pantallas táctiles el tip se
   adapta ("tocá los números que quieras").
3. **Grilla de números**:
   - Estados visuales: disponible (blanco, hover levanta), seleccionado
     (degradado violeta→rosa), reservado (ámbar, deshabilitado, "por pagarse"),
     vendido (gris tachado, deshabilitado).
   - Leyenda de colores sobre la grilla.
   - Para 1000 números la grilla es más densa y con scroll cómodo.
4. **Selección (semántica tipo explorador de archivos, como pidió el cliente):**
   - Click simple → selecciona solo ese número (reemplaza la selección).
   - Click sobre el único seleccionado → lo deselecciona.
   - `Shift`+click → selecciona el rango desde el ancla (última selección)
     hasta el número clickeado, salteando vendidos/reservados.
   - `Ctrl`/`Cmd`+click → agrega o quita ese número sin tocar el resto.
   - En dispositivos táctiles cada tap alterna (toggle), sin modificadores.
5. **Barra inferior fija (carrito)**: aparece al seleccionar; muestra chips con
   los números elegidos (con ✕ para quitar), el total calculado, y los campos
   obligatorios **Nombre** y **Email o teléfono** con validación en vivo.
   Botón "Ir a pagar" habilitado solo con ambos campos válidos.
6. **Modal de pago**: QR grande (trama EMVCo interoperable si está disponible;
   si no, el `init_point` de Checkout Pro), monto, cuenta regresiva de la
   reserva (15:00), botón alternativo "Pagar desde este dispositivo", y estado
   en vivo ("Esperando pago…" → ✅ "¡Pago recibido!"). Al expirar, aviso y
   liberación de números.
7. **Pantalla de éxito**: check animado, números comprados, aclaración de que
   quedan registrados a su nombre.

**SEO / previews:** el `title` y los metadatos Open Graph / Twitter Cards se
derivan de `RAFFLE_NAME` (nunca hardcodeados), con la imagen
`public/og-rifa.jpg` como logo para los previews al compartir el link.

Si la rifa no está publicada, la página muestra "La rifa está en preparación".

### 7.2 Asistente `/configurar`

Cuatro pasos con indicador de progreso, retomables:
1. **Cuenta:** código de acceso (`SETUP_CODE`), email y contraseña (≥10).
2. **Datos de la rifa:** validación en vivo, número final calculado, vista
   previa de los números y recaudación máxima; "Opciones avanzadas" para
   reserva y máximo por compra.
3. **Mercado Pago:** botón "Conectar con Mercado Pago" (OAuth).
4. **Revisar y publicar:** resumen y chequeos automáticos; ❌ bloquea
   publicar, ⚠️ (QR) no. Al publicar va al panel con una bienvenida.

### 7.3 Panel `/admin`

- Login con email y contraseña (o la clave de emergencia del dueño); sin
  sesión redirige a `/admin/login`, con el asistente incompleto a
  `/configurar`.
- **Ventas:** abiertas/pausadas, "Pausar ventas"/"Reanudar ventas" y link
  para compartir (copiar y WhatsApp).
- **Configuración de la rifa:** el mismo formulario del asistente.
- **Mercado Pago:** cuenta, vencimiento del permiso, aviso si la renovación
  falló, "Reconectar" y "Desconectar".
- **Cambiar contraseña** y **descargar copia de seguridad**.
- Métricas: vendidos / reservados / disponibles / recaudado.
- Tabla de órdenes: números, comprador, contacto, monto, estado con color,
  fecha; acción "cancelar / liberar números" para pendientes y conflictos.
- **Venta manual**: formulario para registrar ventas en efectivo o
  transferencia (nombre, contacto opcional, números elegidos de los
  disponibles); la orden se crea ya pagada y los números pasan a "Vendido".
- Auto-refresh cada 10 s.

## 8. Seguridad

- Access token y webhook secret solo server-side; el `.env` está en `.gitignore`.
- Firma de webhooks validada; el estado del pago siempre se re-consulta a la
  API de MP con el access token (nunca se confía en el body del webhook).
- El monto pagado se compara con `total_amount` de la orden antes de marcar `paid`.
- Panel con sesión por cookie httpOnly, SameSite=Lax y Secure en HTTPS
  (7 días; en la base solo el hash del token). Las rutas que modifican exigen
  `Origin` del mismo sitio (CSRF). 10 intentos fallidos por IP bloquean
  15 minutos.
- Contraseñas con scrypt; `ADMIN_KEY` y `SETUP_CODE` comparados en tiempo
  constante. Reset por consola: `npm run admin:reset-password`.
- Tokens de Mercado Pago cifrados en la base (AES-256-GCM); OAuth con `state`
  y PKCE.
- Validación `zod` de todo input de usuario; sanitización implícita por React.
- Rate-limit liviano en memoria para `POST /api/orders` (por IP).

## 9. Tests

- **Unit**: reducer de selección (click/shift/ctrl/touch), cálculo de precios,
  validación de firma de webhook.
- **Integración**: reservas y expiración sobre SQLite en memoria (concurrencia
  de números, sweep, transición paid/conflict); rutas API con mocks del SDK MP.
- **E2E (Playwright, celular emulado)**: asistente completo y recorrido de
  punta a punta (cuenta → rifa → OAuth → chequeos → publicar → compra →
  panel) contra un Mercado Pago simulado (`e2e/mock-mercadopago.mjs`).
- Cobertura objetivo: ≥80 % de `src/lib`.

## 10. Fuera de alcance (v1)

- Registro de compradores, varios organizadores, múltiples rifas simultáneas, reembolsos automáticos,
  notificaciones por email/SMS al comprador, sorteo automático.
