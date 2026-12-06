import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const refresh = vi.fn();
const state: { app: object | null } = { app: { clientId: '1' } };

vi.mock('../config', () => ({ getConfig: () => ({ encryptionKey: 'k'.repeat(32) }) }));
vi.mock('../db', () => ({ getDb: () => ({}) }));
vi.mock('../mp-connection', () => ({ getMpOAuthApp: () => state.app }));
vi.mock('../mp-oauth', () => ({
  refreshMpAccountIfNeeded: (...args: unknown[]) => refresh(...args),
}));

const { startMpTokenRefresher } = await import('../mp-refresher');
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockReset().mockResolvedValue('not_needed');
  state.app = { clientId: '1' };
  clearInterval(globalThis.__rifaMpRefresher);
  globalThis.__rifaMpRefresher = undefined;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  clearInterval(globalThis.__rifaMpRefresher);
  globalThis.__rifaMpRefresher = undefined;
  vi.useRealTimers();
});

describe('startMpTokenRefresher', () => {
  test('revisa el token al minuto de arrancar y después una vez por día', async () => {
    startMpTokenRefresher();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(DAY);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  test('sin la aplicación OAuth configurada no hace nada', async () => {
    state.app = null;
    startMpTokenRefresher();
    await vi.advanceTimersByTimeAsync(DAY);
    expect(refresh).not.toHaveBeenCalled();
  });

  test('una renovación fallida se loguea', async () => {
    refresh.mockResolvedValue('failed');
    startMpTokenRefresher();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(console.error).toHaveBeenCalled();
  });

  test('no se programa dos veces', async () => {
    startMpTokenRefresher();
    startMpTokenRefresher();
    await vi.advanceTimersByTimeAsync(MINUTE);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
