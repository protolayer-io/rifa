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

  test('paso 2: el número final se calcula en vivo y los datos quedan guardados', async ({
    page,
  }) => {
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByLabel('Contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByText('Paso 2 de 4')).toBeVisible();

    await page.getByLabel('Nombre de la rifa').fill('Rifa del Comedor');
    await page.getByLabel('¿Para qué es? (opcional)').fill('Para el techo del comedor');
    await page.getByLabel('Valor de cada número').fill('1.500');
    await page.getByLabel('Cantidad de números').fill('100');
    await page.getByLabel('Número inicial').fill('200');

    const preview = page.getByTestId('settings-preview');
    await expect(preview).toContainText('Tus números van del 200 al 299');
    await expect(preview).toContainText('Recaudación máxima si se venden todos');
    await expect(preview).toContainText('150.000');

    await page.getByRole('button', { name: 'Guardar y seguir' }).click();
    await expect(page.getByText('Paso 3 de 4')).toBeVisible();

    await page.reload();
    await expect(page.getByText('Paso 3 de 4')).toBeVisible();
    await page.getByRole('button', { name: 'Atrás' }).click();
    await expect(page.getByLabel('Nombre de la rifa')).toHaveValue('Rifa del Comedor');
    await expect(page.getByLabel('Número inicial')).toHaveValue('200');
    await expect(page.getByLabel('Valor de cada número')).toHaveValue('1500');
  });

  test('paso 2: un dato inválido muestra el error junto al campo', async ({ page }) => {
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByLabel('Contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.getByRole('button', { name: 'Atrás' }).click();

    await page.getByLabel('Cantidad de números').fill('1');
    await page.getByLabel('Cantidad de números').blur();

    await expect(page.getByText('La cantidad de números tiene que ser al menos 2')).toBeVisible();
  });

  test('paso 3: sin la aplicación OAuth, el organizador conecta con su Access Token', async ({
    page,
  }) => {
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(EMAIL);
    await page.getByLabel('Contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page.getByText('Paso 3 de 4')).toBeVisible();
    await expect(page.getByText('Cargá tus credenciales de Mercado Pago')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mercado Pago Developers' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Siguiente' })).toBeDisabled();

    const token = page.getByLabel('Access Token');
    await token.fill('mi-clave');
    await page.getByRole('button', { name: 'Guardar y verificar' }).click();
    await expect(page.getByText(/no parece un Access Token/)).toBeVisible();

    await token.fill('APP_USR-rechazado-123456');
    await page.getByRole('button', { name: 'Guardar y verificar' }).click();
    await expect(page.getByText(/Mercado Pago no aceptó esa credencial/)).toBeVisible();

    await token.fill('APP_USR-1234567890-120612-abcdef-424242');
    await page.getByRole('button', { name: 'Guardar y verificar' }).click();
    await expect(page.getByText('Paso 4 de 4')).toBeVisible();
    await expect(page.getByText('Cuenta: CLUB_COMEDOR')).toBeVisible();
    await expect(page.getByText('Se pueden crear cobros')).toBeVisible();
  });
});
