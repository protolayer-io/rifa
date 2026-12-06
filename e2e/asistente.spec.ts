import { expect, test } from '@playwright/test';
import { SETUP_CODE } from '../playwright.config';

const EMAIL = 'organizadora@example.com';
const PASSWORD = 'clave-segura-e2e';

test.describe.serial('asistente de configuración', () => {
  test('sin configurar, la página pública muestra que la rifa está en preparación', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText('La rifa está en preparación')).toBeVisible();
  });

  test('paso 1: código incorrecto muestra un error claro', async ({ page }) => {
    await page.goto('/configurar');
    await expect(page.getByText('Paso 1 de 4')).toBeVisible();

    await page.getByLabel('Código de acceso').fill('codigo-equivocado');
    await page.getByLabel('Tu email').fill(EMAIL);
    await page.getByLabel('Elegí una contraseña').fill(PASSWORD);
    await page.getByLabel('Repetí la contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Crear cuenta y seguir' }).click();

    await expect(page.getByText('El código de acceso no es correcto')).toBeVisible();
  });

  test('paso 1: código correcto crea la cuenta y pasa al paso 2', async ({ page }) => {
    await page.goto('/configurar');
    await page.getByLabel('Código de acceso').fill(SETUP_CODE);
    await page.getByLabel('Tu email').fill(EMAIL);
    await page.getByLabel('Elegí una contraseña').fill(PASSWORD);
    await page.getByLabel('Repetí la contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Crear cuenta y seguir' }).click();

    await expect(page.getByText('Paso 2 de 4')).toBeVisible();
  });

  test('otro visitante con el código ya no puede entrar al asistente', async ({ page }) => {
    await page.goto('/configurar');
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test('el organizador entra con su email y retoma en el paso 2', async ({ page }) => {
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByLabel('Contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    // El panel redirige al asistente mientras la configuración no esté completa.
    await expect(page).toHaveURL(/\/configurar$/);
    await expect(page.getByText('Paso 2 de 4')).toBeVisible();
  });
});
