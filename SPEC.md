# Rifa Solidaria — Especificación

## 1. Resumen

**Rifa Solidaria** es un sitio web de una sola página para vender números de una rifa
(típicamente de 100 o de 1000 números). No requiere registro: el comprador ve una
grilla con los números, selecciona uno o varios, ingresa su nombre y contacto, y
paga escaneando un código QR (interoperable: lo leen la app de Mercado Pago y
las apps de los bancos). El sistema confirma el pago en pantalla en tiempo real.

Incluye un panel de administración simple (protegido con clave) para ver ventas
y estados de pago, registrar ventas manuales (efectivo/transferencia) y
cancelar órdenes — lo necesario para realizar el sorteo.

## 2. Stack

| Capa | Elección | Motivo |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Frontend + API en un solo deployable; SSR para carga rápida |
| Estilos | Tailwind CSS 4 | UI prolija y moderna con esfuerzo mínimo |
| Base de datos | SQLite (`better-sqlite3`) | Cero infraestructura, transacciones síncronas atómicas — ideal para la concurrencia de una rifa |
| Pagos | API de Mercado Pago (Instore/QR) + SDK oficial `mercadopago` (v3) | QR interoperable EMVCo como vía principal; Checkout Pro (`init_point`) como fallback y botón de pago |
| QR | `qrcode` (npm) | El `qr_data` EMVCo (o el `init_point` de fallback) se renderiza como QR en el cliente |
| Tests | Vitest | Unit tests de la lógica core |

**Requisito de deploy:** proceso Node persistente con disco (VPS, Railway,
Fly.io, etc.). No serverless puro: SQLite necesita disco persistente y la URL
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

### 3.3 Credenciales necesarias (cuenta MP Argentina)

Desde [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app)
crear una aplicación y obtener:

| Variable | Qué es | Dónde se usa |
|---|---|---|
| `MP_ACCESS_TOKEN` | Credencial privada (`APP_USR-…`) | Crear preferencias y consultar pagos (server) |
| `NEXT_PUBLIC_MP_PUBLIC_KEY` | Credencial pública | Reservada para futuros widgets del SDK JS (no imprescindible en este flujo) |
| `MP_WEBHOOK_SECRET` | Clave secreta de webhooks (se genera al configurar la URL de notificaciones en el panel) | Validar `x-signature` |
| `MP_POS_EXTERNAL_ID` | Identificador de la caja (POS) del QR interoperable (default `RIFASOLIDARIA1`) | Crear/reusar la caja del QR Instore |

El *user id* de la cuenta (collector) **no** se configura: se detecta solo a
partir del access token vía `GET /users/me`.

Para probar: usar las credenciales de prueba de la aplicación y cuentas de
prueba comprador/vendedor que provee MP.

## 4. Configuración (`.env`)

```
RAFFLE_NAME="Rifa Solidaria"
RAFFLE_TOTAL_NUMBERS=100          # 100 o 1000 (o cualquier N ≥ 2)
RAFFLE_START_NUMBER=1             # primer número; con 200 y TOTAL=100 → 200 a 299
RAFFLE_PRICE_PER_NUMBER=1500      # precio por número en ARS
RESERVATION_MINUTES=15            # cuánto se reservan los números sin pagar
MAX_NUMBERS_PER_ORDER=20          # tope de números por compra
APP_BASE_URL=https://rifa.midominio.com
ADMIN_KEY=una-clave-larga-secreta # acceso al panel /admin
MP_ACCESS_TOKEN=APP_USR-...
NEXT_PUBLIC_MP_PUBLIC_KEY=APP_USR-...
MP_WEBHOOK_SECRET=...
MP_POS_EXTERNAL_ID=RIFASOLIDARIA1      # caja del QR interoperable (opcional)
DATABASE_PATH=./data/rifa.db      # opcional
```

La configuración se valida con `zod` al arrancar: si falta una variable
obligatoria el servidor falla con un mensaje claro.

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
| `GET /api/health` | Público: `{ status: "ok" }`. Con `Authorization: Bearer <ADMIN_KEY>`: diagnóstico de deploy (qué variables llegaron al proceso, sin exponer valores), commit deployado y último error del QR interoperable |
| `GET /api/admin/orders` | Lista completa de órdenes con números (header `Authorization: Bearer {ADMIN_KEY}`) |
| `POST /api/admin/orders/{id}/cancel` | Cancela una orden pendiente/conflictiva y libera sus números (misma auth) |
| `POST /api/admin/orders/manual` | Registra una venta manual (efectivo/transferencia): la orden nace pagada. Body `{name, contact?, numbers[]}` (misma auth) |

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

### 7.2 Panel `/admin`

- Gate simple: input de clave (se guarda en `sessionStorage`, viaja como
  `Bearer`).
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
- Panel admin protegido por `ADMIN_KEY` (comparación en tiempo constante).
- Validación `zod` de todo input de usuario; sanitización implícita por React.
- Rate-limit liviano en memoria para `POST /api/orders` (por IP).

## 9. Tests

- **Unit**: reducer de selección (click/shift/ctrl/touch), cálculo de precios,
  validación de firma de webhook.
- **Integración**: reservas y expiración sobre SQLite en memoria (concurrencia
  de números, sweep, transición paid/conflict); rutas API con mocks del SDK MP.
- Cobertura objetivo: ≥80 % de `src/lib`.

## 10. Fuera de alcance (v1)

- Login/registro, múltiples rifas simultáneas, reembolsos automáticos,
  notificaciones por email/SMS al comprador, sorteo automático.
