import { describe, expect, test } from 'vitest';
import { createDb } from '../db';
import {
  addPaymentMethod,
  deletePaymentMethod,
  listPaymentMethods,
  MAX_PAYMENT_METHODS,
  methodFields,
  PaymentMethodValidationError,
  updatePaymentMethod,
} from '../payment-methods';

describe('medios de pago', () => {
  test('agrega cada tipo con sus datos y los lista en orden', () => {
    const db = createDb(':memory:');
    addPaymentMethod(db, { region: 'AR', kind: 'bank_ar', holder: 'Comedor', fields: { alias: 'comedor.ayuda', cbu: '', bank: '' } });
    addPaymentMethod(db, { region: 'VE', kind: 'pago_movil', fields: { bank: 'Banesco', phone: '0414-1234567' } });
    addPaymentMethod(db, { region: 'INT', kind: 'zelle', fields: { account: 'ayuda@example.com' }, instructions: 'Mandá el comprobante' });

    const methods = listPaymentMethods(db);
    expect(methods.map((m) => m.kind)).toEqual(['bank_ar', 'pago_movil', 'zelle']);
    expect(methods[0]).toMatchObject({ region: 'AR', holder: 'Comedor', fields: { alias: 'comedor.ayuda' }, instructions: null });
    // Los campos vacíos no se guardan
    expect(methods[0].fields).not.toHaveProperty('cbu');
    expect(methods[2].instructions).toBe('Mandá el comprobante');
  });

  test.each([
    [{ region: 'AR', kind: 'bank_ar', fields: {} }, /alias o el CBU/],
    [{ region: 'AR', kind: 'bank_ar', fields: { cbu: '123' } }, /22 números/],
    [{ region: 'VE', kind: 'pago_movil', fields: { bank: 'Banesco' } }, /teléfono/],
    [{ region: 'INT', kind: 'zelle', fields: {} }, /email o teléfono/],
    [{ region: 'INT', kind: 'paypal', fields: {} }, /email o link/],
    [{ region: 'INT', kind: 'other', fields: { account: 'x' } }, /nombre del medio/],
    [{ region: 'XX', kind: 'zelle', fields: { account: 'a@b.com' } }, /país/],
    [{ region: 'AR', kind: 'cripto', fields: {} }, /medio/],
    [{ region: 'AR', kind: 'zelle', fields: { account: 'a@b.com' }, instructions: 'x'.repeat(301) }, /300/],
  ])('valida %j', (input, message) => {
    const db = createDb(':memory:');
    expect(() => addPaymentMethod(db, input as never)).toThrow(PaymentMethodValidationError);
    expect(() => addPaymentMethod(db, input as never)).toThrow(message);
  });

  test('ignora campos que no son del tipo', () => {
    const db = createDb(':memory:');
    const method = addPaymentMethod(db, { region: 'INT', kind: 'paypal', fields: { account: 'paypal.me/ayuda', cbu: '0'.repeat(22) } as never });
    expect(method.fields).toEqual({ account: 'paypal.me/ayuda' });
  });

  test(`no más de ${MAX_PAYMENT_METHODS}`, () => {
    const db = createDb(':memory:');
    for (let i = 0; i < MAX_PAYMENT_METHODS; i++) addPaymentMethod(db, { region: 'INT', kind: 'zelle', fields: { account: `a${i}@b.com` } });
    expect(() => addPaymentMethod(db, { region: 'INT', kind: 'zelle', fields: { account: 'z@b.com' } })).toThrow(/hasta/);
  });

  test('editar y borrar', () => {
    const db = createDb(':memory:');
    const a = addPaymentMethod(db, { region: 'INT', kind: 'zelle', fields: { account: 'a@b.com' } });
    const b = addPaymentMethod(db, { region: 'INT', kind: 'paypal', fields: { account: 'paypal.me/x' } });
    expect(updatePaymentMethod(db, a.id, { region: 'US', kind: 'zelle', fields: { account: 'nuevo@b.com' } })).toMatchObject({ region: 'US', fields: { account: 'nuevo@b.com' } });
    expect(updatePaymentMethod(db, 'no-existe', { region: 'US', kind: 'zelle', fields: { account: 'x@b.com' } })).toBeNull();
    expect(deletePaymentMethod(db, a.id)).toBe(true);
    expect(deletePaymentMethod(db, a.id)).toBe(false);
    expect(listPaymentMethods(db)).toEqual([expect.objectContaining({ id: b.id, position: 0 })]);
  });

  test('methodFields arma las filas para mostrar, en orden', () => {
    expect(
      methodFields({ id: 'x', position: 0, region: 'VE', kind: 'pago_movil', holder: 'Ana', instructions: null, fields: { phone: '0414', bank: 'Banesco' } }),
    ).toEqual([
      { label: 'Banco', value: 'Banesco' },
      { label: 'Teléfono', value: '0414' },
      { label: 'Titular', value: 'Ana' },
    ]);
  });
});
