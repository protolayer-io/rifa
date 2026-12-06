import { describe, expect, test } from 'vitest';
import { formFromSettings, parseSettingsForm, EMPTY_SETTINGS_FORM } from '../settings-form';

const FORM = {
  raffleName: 'Rifa del Club',
  raffleDescription: '',
  pricePerNumberArs: '1500',
  startNumber: '1',
  totalNumbers: '100',
  reservationMinutes: '15',
  maxNumbersPerOrder: '20',
};

describe('parseSettingsForm', () => {
  test('un formulario válido no tiene errores y calcula el número final', () => {
    const result = parseSettingsForm(FORM);
    expect(result.errors).toEqual({});
    expect(result.range).toEqual({ first: 1, last: 100, total: 100 });
    expect(result.maxRevenueCents).toBe(15_000_000);
    expect(result.input).toMatchObject({ pricePerNumberArs: 1500, totalNumbers: 100 });
  });

  test('acepta el precio con coma decimal y puntos de miles', () => {
    expect(parseSettingsForm({ ...FORM, pricePerNumberArs: '1.500,50' }).input?.pricePerNumberArs).toBe(
      1500.5,
    );
    expect(parseSettingsForm({ ...FORM, pricePerNumberArs: '1500,5' }).input?.pricePerNumberArs).toBe(
      1500.5,
    );
  });

  test.each([
    ['1.500', 1500],
    ['10.000', 10_000],
    ['1.000.000', 1_000_000],
    ['1500.50', 1500.5],
    ['1500', 1500],
  ])('el precio "%s" se lee como %d pesos', (text, expected) => {
    expect(parseSettingsForm({ ...FORM, pricePerNumberArs: text }).input?.pricePerNumberArs).toBe(
      expected,
    );
  });

  test('el número final se calcula en vivo aunque otro campo tenga errores', () => {
    const result = parseSettingsForm({ ...FORM, raffleName: '', startNumber: '100', totalNumbers: '50' });
    expect(result.range?.last).toBe(149);
    expect(result.errors.raffleName).toMatch(/nombre/i);
    expect(result.input).toBeNull();
  });

  test('marca el campo con el error', () => {
    const result = parseSettingsForm({ ...FORM, totalNumbers: '1', pricePerNumberArs: '0' });
    expect(result.errors.totalNumbers).toMatch(/al menos 2/);
    expect(result.errors.pricePerNumberArs).toMatch(/mayor a 0/);
    expect(result.range).toBeNull();
  });

  test('un campo numérico vacío pide completarlo', () => {
    expect(parseSettingsForm({ ...FORM, totalNumbers: '' }).errors.totalNumbers).toMatch(/Ingresá/);
  });
});

describe('formFromSettings', () => {
  test('sin configuración usa los valores sugeridos', () => {
    expect(formFromSettings(null)).toEqual(EMPTY_SETTINGS_FORM);
  });

  test('carga la configuración guardada (precio en pesos)', () => {
    const form = formFromSettings({
      raffleName: 'Rifa',
      raffleDescription: null,
      unitPriceCents: 150_050,
      startNumber: 1,
      totalNumbers: 100,
      lastNumber: 100,
      reservationMinutes: 15,
      maxNumbersPerOrder: 20,
      setupCompletedAt: null,
      publishedAt: null,
      updatedAt: 'x',
    });
    expect(form).toMatchObject({ pricePerNumberArs: '1500,5', raffleDescription: '' });
  });
});
