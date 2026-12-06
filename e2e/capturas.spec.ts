import { expect, test, type Page } from '@playwright/test';
import { SETUP_CODE } from '../playwright.config';

/**
 * Capturas del README (docs/img), sacadas del recorrido real en un celular.
 * Se regeneran con `npm run build && npm run docs:capturas`.
 */
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `docs/img/${name}.png`, animations: 'disabled' });

test('capturas de la guía del organizador', async ({ page }) => {
  await page.goto('/configurar');
  await page.getByLabel('Código de acceso').fill(SETUP_CODE);
  await page.getByLabel('Tu email').fill('comedor@example.com');
  await page.getByLabel('Elegí una contraseña').fill('clave-segura-123');
  await page.getByLabel('Repetí la contraseña').fill('clave-segura-123');
  await shot(page, '01-paso-1-cuenta');
  await page.getByRole('button', { name: 'Crear cuenta y seguir' }).click();

  await expect(page.getByText('Paso 2 de 4')).toBeVisible();
  await page.getByLabel('Nombre de la rifa').fill('Rifa Solidaria del Club');
  await page.getByLabel('¿Para qué es? (opcional)').fill('Para arreglar el techo del comedor');
  await page.getByLabel('Valor de cada número').fill('1.500');
  await page.getByLabel('Cantidad de números').fill('100');
  await page.getByTestId('settings-preview').scrollIntoViewIfNeeded();
  await shot(page, '02-paso-2-datos');
  await page.getByRole('button', { name: 'Guardar y seguir' }).click();

  await expect(page.getByText('Paso 3 de 4')).toBeVisible();
  await shot(page, '03-paso-3-mercadopago');

  const start = await page.request.get('/api/mercadopago/oauth/start', { maxRedirects: 0 });
  const authorize = new URL(start.headers()['location']);
  const back = new URL(authorize.searchParams.get('redirect_uri') ?? '');
  back.searchParams.set('code', 'TG-capturas');
  back.searchParams.set('state', authorize.searchParams.get('state') ?? '');
  await page.goto(back.toString());

  await expect(page.getByText('Mercado Pago aceptó un cobro de prueba')).toBeVisible();
  await shot(page, '04-paso-4-publicar');
  await page.getByRole('button', { name: 'Publicar rifa 🎉' }).click();

  await expect(page.getByText('¡Tu rifa está publicada!')).toBeVisible();
  await shot(page, '05-panel');

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rifa Solidaria del Club' })).toBeVisible();
  await page.getByRole('button', { name: /^Número 7\b/ }).click();
  await page.getByRole('button', { name: /^Número 13\b/ }).click();
  await shot(page, '06-pagina-publica');
});
