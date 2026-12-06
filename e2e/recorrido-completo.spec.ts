import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { MOCK_MP_PORT, SETUP_CODE } from '../playwright.config';

/**
 * Recorrido completo del organizador con Mercado Pago simulado:
 * código → cuenta → datos → conectar → publicar → panel; después, la grilla.
 */
test('el organizador configura y publica la rifa de punta a punta', async ({ page }) => {
  // Paso 1
  await page.goto('/configurar');
  await page.getByLabel('Código de acceso').fill(SETUP_CODE);
  await page.getByLabel('Tu email').fill('comedor@example.com');
  await page.getByLabel('Elegí una contraseña').fill('clave-segura-e2e');
  await page.getByLabel('Repetí la contraseña').fill('clave-segura-e2e');
  await page.getByRole('button', { name: 'Crear cuenta y seguir' }).click();

  // Paso 2
  await expect(page.getByText('Paso 2 de 4')).toBeVisible();
  await page.getByLabel('Nombre de la rifa').fill('Rifa del Comedor E2E');
  await page.getByLabel('Valor de cada número').fill('2000');
  await page.getByLabel('Cantidad de números').fill('50');
  await page.getByRole('button', { name: 'Guardar y seguir' }).click();

  // Paso 3
  await expect(page.getByText('Paso 3 de 4')).toBeVisible();
  const connect = page.getByRole('link', { name: 'Conectar con Mercado Pago' });
  await expect(connect).toHaveAttribute('href', '/api/mercadopago/oauth/start');

  // "Conectar": el sitio redirige a Mercado Pago (con las cookies del navegador).
  const start = await page.request.get('/api/mercadopago/oauth/start', { maxRedirects: 0 });
  expect(start.status()).toBe(307);
  const authorize = new URL(start.headers()['location']);
  expect(authorize.origin).toBe('https://auth.mercadopago.com');
  expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');

  // En Mercado Pago la persona toca "Permitir" y vuelve con el código.
  const back = new URL(authorize.searchParams.get('redirect_uri') ?? '');
  back.searchParams.set('code', 'TG-e2e-code');
  back.searchParams.set('state', authorize.searchParams.get('state') ?? '');
  await page.goto(back.toString());

  // Paso 4: vuelve de Mercado Pago con la cuenta conectada
  await expect(page.getByText('Paso 4 de 4')).toBeVisible();
  await expect(page.getByText('Cuenta: CLUB_COMEDOR')).toBeVisible();
  await expect(page.getByText('Mercado Pago aceptó un cobro de prueba')).toBeVisible();
  await expect(page.getByText('Del 1 al 50')).toBeVisible();
  const publish = page.getByRole('button', { name: 'Publicar rifa 🎉' });
  await expect(publish).toBeEnabled();
  await publish.click();

  // Panel con la bienvenida y el link para compartir
  await expect(page).toHaveURL(/\/admin\?bienvenida=1$/);
  await expect(page.getByText('¡Tu rifa está publicada!')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Compartir por WhatsApp' })).toHaveAttribute(
    'href',
    /wa\.me.*localhost%3A3101/,
  );

  // La página pública ya muestra la grilla
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rifa del Comedor E2E' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Número 50/ })).toBeVisible();

  // Cualquiera puede compartir la rifa desde la página pública
  await expect(page.getByRole('heading', { name: 'Compartí la rifa' })).toBeVisible();
  const whatsapp = page.getByRole('link', { name: 'Compartir por WhatsApp' });
  await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
  const message = decodeURIComponent(
    new URL((await whatsapp.getAttribute('href')) ?? '').searchParams.get('text') ?? '',
  );
  expect(message).toContain('Rifa del Comedor E2E');
  expect(message).toContain('http://localhost:3101');

  // Panel: editar el precio se refleja en la página sin redeploy
  await page.goto('/admin');
  await page.getByLabel('Valor de cada número').fill('2.500');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText(/2\.500/).first()).toBeVisible();

  // Panel: subir una foto de la causa → se ve en la página y en la vista previa al compartir
  await page.goto('/admin');
  const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#a855f7' } })
    .jpeg()
    .toBuffer();
  await page.getByLabel('Agregar una foto').setInputFiles({ name: 'causa.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect(page.getByText('⭐ Principal')).toBeVisible();
  await page.goto('/');
  const cover = page.getByRole('region', { name: 'Fotos' }).getByRole('img');
  await expect(cover).toBeVisible();
  await expect(cover).toHaveAttribute('src', /^\/api\/images\/[0-9a-f-]{36}$/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/api\/images\/[0-9a-f-]{36}\?v=og$/);

  // Panel: cargar la historia → se ve en la página, con formato y sin interpretar HTML
  await page.goto('/admin');
  await page.getByLabel('Nombre de quien recibe la ayuda').fill('Ana');
  await page.getByLabel('Edad', { exact: true }).fill('67');
  await page.getByLabel('Ciudad o país').fill('La Plata');
  await page.getByLabel('La historia', { exact: true }).fill('Necesita **medicamentos**.\n\n- Estudios\n- <script>alert(1)</script>');
  await page.getByLabel('Frase destacada').fill('Cada aporte suma');
  await page.getByRole('button', { name: 'Guardar historia' }).click();
  await expect(page.getByText('Historia guardada')).toBeVisible();
  await page.goto('/');
  const historia = page.getByRole('region', { name: 'La historia' });
  await expect(historia.getByText('67 años · 📍 La Plata')).toBeVisible();
  await expect(historia.locator('strong', { hasText: 'medicamentos' })).toBeVisible();
  await expect(historia.getByRole('listitem').filter({ hasText: '<script>alert(1)</script>' })).toBeVisible();
  await expect(historia.getByText('Cada aporte suma')).toBeVisible();

  // Panel: publicar novedades → la más nueva aparece primera, con su ancla
  await page.goto('/admin');
  for (const text of ['Ana empezó el tratamiento.', 'Ana salió de **terapia intensiva**.']) {
    await page.getByLabel('Publicar una novedad').fill(text);
    await page.getByRole('button', { name: 'Publicar novedad' }).click();
    await expect(page.getByText('Novedad publicada')).toBeVisible();
  }
  await page.goto('/');
  const novedades = page.getByRole('region', { name: 'Novedades' }).getByRole('listitem');
  await expect(novedades.first()).toContainText('Ana salió de terapia intensiva.');
  await expect(novedades.first().locator('strong', { hasText: 'terapia intensiva' })).toBeVisible();
  await expect(novedades.first()).toHaveAttribute('id', /^novedad-[0-9a-f-]{36}$/);
  await expect(novedades.nth(1)).toContainText('Ana empezó el tratamiento.');

  // Pausar las ventas muestra "en preparación"; reanudarlas vuelve a abrirlas
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Pausar ventas' }).click();
  await expect(page.getByRole('button', { name: 'Reanudar ventas' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('La rifa está en preparación')).toBeVisible();
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Reanudar ventas' }).click();
  await expect(page.getByRole('button', { name: 'Pausar ventas' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Número 1\b/ })).toBeVisible();

  // Panel: premio y fecha del sorteo → se ven en la página
  await page.goto('/admin');
  await page.getByLabel('Premio').fill('Una bicicleta');
  await page.getByLabel('Fecha y hora del sorteo (hora de Argentina)').fill('2099-12-24T21:00');
  await page.getByRole('button', { name: 'Guardar sorteo' }).click();
  await expect(page.getByText('Sorteo guardado')).toBeVisible();
  await page.goto('/');
  const sorteo = page.getByRole('region', { name: 'Premio y sorteo' });
  await expect(sorteo.getByText('Una bicicleta')).toBeVisible();
  await expect(sorteo.getByText(/24 de diciembre de 2099.*21:00/)).toBeVisible();

  // Panel: otras formas de ayudar → se ven en la página, agrupadas por país
  await page.goto('/admin');
  await page.getByRole('button', { name: '+ Agregar un medio' }).click();
  await page.getByLabel('País o región').selectOption('VE');
  await page.getByLabel('Medio', { exact: true }).selectOption('pago_movil');
  await page.getByLabel('Banco', { exact: true }).fill('Banesco');
  await page.getByLabel('Teléfono').fill('0414-1234567');
  await page.getByRole('button', { name: 'Agregar medio' }).click();
  await expect(page.getByText('Banesco · 0414-1234567')).toBeVisible();
  await page.goto('/');
  const otras = page.getByRole('region', { name: 'Otras formas de ayudar' });
  await expect(otras.getByRole('heading', { name: '🇻🇪 Venezuela' })).toBeVisible();
  await expect(otras.getByText('0414-1234567')).toBeVisible();
  await expect(otras.getByRole('button', { name: 'Copiar Teléfono' })).toBeVisible();

  // Panel: meta de recaudación → la página muestra "Llevamos $0 de $100.000"
  await page.goto('/admin');
  await page.getByLabel('Meta de recaudación en pesos (opcional)').fill('100000');
  await page.getByRole('button', { name: 'Guardar meta' }).click();
  await expect(page.getByText('Meta guardada')).toBeVisible();
  await page.goto('/');
  const meta = page.getByRole('region', { name: 'Meta de recaudación' });
  await expect(meta).toContainText(/Llevamos\s*\$\s*0 de \$\s*100\.000/);

  // Reserva por transferencia: activar → reservar → confirmar en el panel → vendido
  await page.goto('/admin');
  await page.getByLabel(/Reservar números pagando por transferencia/).check();
  await page.getByLabel('WhatsApp para el comprobante (opcional)').fill('+54 9 11 5555-6666');
  await page.getByRole('button', { name: 'Guardar reservas por transferencia' }).click();
  await expect(page.getByText('✅ Guardado.')).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'Número 12', exact: true }).click();
  await page.getByLabel('Tu nombre', { exact: true }).fill('Luis Pérez');
  await page.getByLabel('Email o teléfono', { exact: true }).fill('luis@example.com');
  await page.getByRole('button', { name: 'Pagar por transferencia u otro medio' }).click();
  const reserva = page.getByRole('dialog', { name: /esperando tu pago/ });
  await expect(reserva.getByText(/Código de tu orden/)).toBeVisible();
  await expect(reserva.getByRole('link', { name: 'Mandar el comprobante por WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/5491155556666\?text=/);
  await reserva.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('button', { name: 'Número 12, reservado' })).toBeVisible();
  await page.goto('/admin');
  const fila = page.getByRole('row').filter({ hasText: 'Luis Pérez' });
  await expect(fila.getByText('Esperando comprobante')).toBeVisible();
  await fila.getByRole('button', { name: 'Confirmar pago' }).click();
  await expect(fila.getByText('Pagada (manual)')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Número 12, vendido' })).toBeVisible();
  // La venta confirmada mueve la meta (precio $2.500)
  await expect(meta).toContainText(/Llevamos\s*\$\s*2\.500 de \$\s*100\.000/);
  await expect(meta.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');

  // Compra con QR (API de Orders simulada): elegir → pagar el QR → "¡Pago recibido!"
  await page.goto('/');
  await page.getByRole('button', { name: 'Número 20', exact: true }).click();
  await page.getByLabel('Tu nombre', { exact: true }).fill('Marta Gómez');
  await page.getByLabel('Email o teléfono', { exact: true }).fill('marta@example.com');
  const compra = page.waitForResponse((r) => r.url().endsWith('/api/orders') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Ir a pagar' }).click();
  const { data: orden } = await (await compra).json();
  expect(orden.qrData).toMatch(/^000201/);
  expect(orden.initPoint).toContain('order_id=ORDTST');
  await page.request.post(`http://localhost:${MOCK_MP_PORT}/__e2e/pay?external_reference=${orden.orderId}`);
  await expect(page.getByText('¡Pago recibido!')).toBeVisible({ timeout: 20_000 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Número 20, vendido' })).toBeVisible();

  // Donación con QR (API de Orders simulada) → se acredita y suma en el panel
  const donacion = page.getByRole('region', { name: 'Doná lo que quieras' });
  await donacion.getByLabel('Donación anónima').check();
  const donada = page.waitForResponse((r) => r.url().endsWith('/api/donations'));
  await donacion.getByRole('button', { name: /^Donar/ }).click();
  const { data: aporte } = await (await donada).json();
  await page.request.post(`http://localhost:${MOCK_MP_PORT}/__e2e/pay?external_reference=${aporte.orderId}`);
  await expect(page.getByText('¡Gracias por tu donación!')).toBeVisible({ timeout: 20_000 });
  await page.goto('/admin');
  await expect(page.getByText('De eso, en donaciones')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: '💝 Donación' })).toContainText('Anónimo');

  // Donaciones: la sección valida el monto; el panel puede ocultarla
  await page.goto('/');
  const dona = page.getByRole('region', { name: 'Doná lo que quieras' });
  await expect(dona.getByRole('group', { name: 'Monto' }).getByRole('button', { name: /5\.000/ })).toHaveAttribute('aria-pressed', 'true');
  await dona.getByRole('button', { name: 'Otro' }).click();
  await dona.getByLabel('Otro monto en pesos').fill('50');
  await dona.getByLabel('Donación anónima').check();
  await dona.getByRole('button', { name: /^Donar/ }).click();
  await expect(dona.getByRole('alert')).toContainText('al menos');
  await page.goto('/admin');
  const saved = page.waitForResponse((res) => res.url().endsWith('/api/admin/donations'));
  await page.getByLabel(/Doná lo que quieras/).uncheck();
  expect((await saved).ok()).toBe(true);
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Doná lo que quieras' })).toHaveCount(0);

  // Mercado Pago: muestra la cuenta conectada y el vencimiento del permiso
  await page.goto('/admin');
  await expect(page.getByText(/El permiso vence el/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Reconectar' })).toBeVisible();
});
