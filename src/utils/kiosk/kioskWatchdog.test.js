import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { initKioskWatchdog, teardownKioskWatchdog, canSafelyReload } from './kioskWatchdog';

describe('kioskWatchdog 24/7 guardian', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    teardownKioskWatchdog();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    teardownKioskWatchdog();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('initKioskWatchdog is idempotent and does not attach duplicate timers or listeners', () => {
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');
    const addEventListenerSpy = vi.spyOn(window, 'addEventListener');

    initKioskWatchdog();
    initKioskWatchdog();
    initKioskWatchdog();

    // Only 1 maintenance reload timer is scheduled
    expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
    // Only 2 listeners (online, offline) are registered
    expect(addEventListenerSpy).toHaveBeenCalledTimes(2);
  });

  it('teardownKioskWatchdog cleans up registered timers and listeners', () => {
    const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');

    initKioskWatchdog();
    teardownKioskWatchdog();

    expect(removeEventListenerSpy).toHaveBeenCalledWith('online', expect.any(Function));
    expect(removeEventListenerSpy).toHaveBeenCalledWith('offline', expect.any(Function));
  });

  it('canSafelyReload returns false if browser navigator is offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const safe = await canSafelyReload();
    expect(safe).toBe(false);
  });

  it('canSafelyReload returns true if navigator is online and probe succeeds', async () => {
    // Assert that the probed asset actually exists in the public directory on disk
    const manifestPath = path.resolve(__dirname, '../../../public/manifest.json');
    expect(fs.existsSync(manifestPath)).toBe(true);

    vi.stubGlobal('navigator', { onLine: true });
    global.fetch.mockResolvedValueOnce({ ok: true, status: 200 });
    const safe = await canSafelyReload();
    expect(safe).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      '/manifest.json',
      expect.objectContaining({ method: 'HEAD', cache: 'no-store', signal: expect.any(AbortSignal) })
    );
  });

  it('canSafelyReload returns true if probe returns 405 Method Not Allowed (server is online)', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    global.fetch.mockResolvedValueOnce({ ok: false, status: 405 });
    const safe = await canSafelyReload();
    expect(safe).toBe(true);
  });

  it('canSafelyReload returns false if network probe fails', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    global.fetch.mockRejectedValueOnce(new Error('Probe timeout'));
    const safe = await canSafelyReload();
    expect(safe).toBe(false);
  });

  it('online event triggers callback and dispatches kiosk:online window event', () => {
    const onlineCallback = vi.fn();
    const kioskOnlineEventSpy = vi.fn();
    window.addEventListener('kiosk:online', kioskOnlineEventSpy);

    initKioskWatchdog(onlineCallback);

    window.dispatchEvent(new Event('online'));

    expect(onlineCallback).toHaveBeenCalledTimes(1);
    expect(kioskOnlineEventSpy).toHaveBeenCalledTimes(1);

    window.removeEventListener('kiosk:online', kioskOnlineEventSpy);
  });

  describe('scheduled 04:00 reload', () => {
    let reload;

    beforeEach(() => {
      reload = vi.fn();
      vi.stubGlobal('location', { reload });
      vi.stubGlobal('navigator', { onLine: true });
      vi.setSystemTime(new Date('2026-06-10T03:59:30'));
    });

    it('reloads at 04:00 when the probe succeeds', async () => {
      global.fetch.mockResolvedValue({ ok: true, status: 200 });
      initKioskWatchdog();

      await vi.advanceTimersByTimeAsync(31 * 1000);
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('does not reload or retry if torn down while the probe is in flight', async () => {
      let resolveProbe;
      global.fetch.mockReturnValue(new Promise((resolve) => { resolveProbe = resolve; }));
      initKioskWatchdog();

      await vi.advanceTimersByTimeAsync(31 * 1000); // probe starts, still pending
      teardownKioskWatchdog();
      resolveProbe({ ok: true, status: 200 });
      await vi.advanceTimersByTimeAsync(0);

      expect(reload).not.toHaveBeenCalled();
      // a stale init must not leave a retry timer behind either
      expect(vi.getTimerCount()).toBe(0);
    });

    it('does not reload from an old init after a newer init replaced it', async () => {
      let resolveProbe;
      global.fetch.mockReturnValueOnce(new Promise((resolve) => { resolveProbe = resolve; }));
      initKioskWatchdog();
      await vi.advanceTimersByTimeAsync(31 * 1000);

      teardownKioskWatchdog();
      initKioskWatchdog(); // isInitialized is true again, but with a new token
      resolveProbe({ ok: true, status: 200 });
      await vi.advanceTimersByTimeAsync(0);

      expect(reload).not.toHaveBeenCalled();
    });

    it('retries every 15 min inside the 04:00-06:00 window, then waits for the next night', async () => {
      global.fetch.mockRejectedValue(new Error('offline'));
      initKioskWatchdog();

      await vi.advanceTimersByTimeAsync(31 * 1000); // 04:00 probe
      await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000); // up to ~07:00
      // probes at 04:00, 04:15, ... 05:45
      expect(global.fetch).toHaveBeenCalledTimes(8);
      expect(reload).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(21 * 60 * 60 * 1000); // past next 04:00
      expect(global.fetch).toHaveBeenCalledTimes(9);
    });
  });

  it('canSafelyReload aborts a stalled probe after its deadline', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    global.fetch.mockImplementation(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        })
    );

    const pending = canSafelyReload();
    await vi.advanceTimersByTimeAsync(10 * 1000);
    expect(await pending).toBe(false);
  });
});
