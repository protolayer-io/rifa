import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const reconcile = vi.fn();
const config = { mpAccessToken: 'TEST-token' as string | undefined };

vi.mock('../mp-connection', () => ({ getActiveAccessToken: () => config.mpAccessToken ?? null }));
vi.mock('../db', () => ({ getDb: () => ({}) }));
vi.mock('../mercadopago', () => ({ findApprovedPaymentByOrder: vi.fn() }));
vi.mock('../payments', () => ({
  reconcileRecentlyExpired: (...args: unknown[]) => reconcile(...args),
}));

const { startPaymentReconciler } = await import('../reconciler');

const TWO_MINUTES = 2 * 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  reconcile.mockReset().mockResolvedValue(0);
  config.mpAccessToken = 'TEST-token';
  clearInterval(globalThis.__rifaReconciler);
  globalThis.__rifaReconciler = undefined;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  clearInterval(globalThis.__rifaReconciler);
  globalThis.__rifaReconciler = undefined;
  vi.useRealTimers();
});

describe('startPaymentReconciler', () => {
  test('reconcilia en cada intervalo de 2 minutos', async () => {
    startPaymentReconciler();
    expect(reconcile).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(TWO_MINUTES);
    expect(reconcile).toHaveBeenCalledTimes(1);
    expect(reconcile.mock.calls[0][2]).toMatchObject({ windowMinutes: 60 });

    await vi.advanceTimersByTimeAsync(TWO_MINUTES);
    expect(reconcile).toHaveBeenCalledTimes(2);
  });

  test('no consulta Mercado Pago mientras no haya una cuenta conectada', async () => {
    config.mpAccessToken = undefined;

    startPaymentReconciler();
    await vi.advanceTimersByTimeAsync(TWO_MINUTES);

    expect(reconcile).not.toHaveBeenCalled();
  });

  test('no programa dos veces si se llama de nuevo (hot reload)', async () => {
    startPaymentReconciler();
    startPaymentReconciler();

    await vi.advanceTimersByTimeAsync(TWO_MINUTES);

    expect(reconcile).toHaveBeenCalledTimes(1);
  });

  test('no superpone ejecuciones si una tarda más que el intervalo', async () => {
    let finish: () => void = () => {};
    reconcile.mockImplementation(() => new Promise<number>((r) => (finish = () => r(0))));
    startPaymentReconciler();

    await vi.advanceTimersByTimeAsync(TWO_MINUTES * 2);
    expect(reconcile).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(TWO_MINUTES);
    expect(reconcile).toHaveBeenCalledTimes(2);
  });

  test('un error en la reconciliación no detiene los próximos intentos', async () => {
    reconcile.mockRejectedValueOnce(new Error('MP caído'));
    startPaymentReconciler();

    await vi.advanceTimersByTimeAsync(TWO_MINUTES * 2);

    expect(reconcile).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalled();
  });
});
