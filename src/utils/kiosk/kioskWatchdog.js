/**
 * 24/7 Kiosk Watchdog
 *
 * Designed specifically for unattended digital signage displays.
 * Performs scheduled off-hours soft reloads (at 04:00 AM) to clear
 * Chromium V8 heap memory fragmentation and GPU texture allocations,
 * and monitors online/offline connectivity with offline reload protection.
 */

const PROBE_TIMEOUT_MS = 10000;
const MAINTENANCE_HOUR = 4; // reload window opens at 04:00 ...
const MAINTENANCE_WINDOW_MS = 2 * 60 * 60 * 1000; // ... and closes at 06:00
const RETRY_MS = 15 * 60 * 1000;

let isInitialized = false;
let activeToken = null; // identifies the current init; torn-down inits must not act
let reloadTimer = null;
let onlineHandler = null;
let offlineHandler = null;

export async function canSafelyReload() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    const publicUrl = (typeof process !== 'undefined' && process.env?.PUBLIC_URL) || '';
    const probePath = `${publicUrl}/manifest.json` || '/manifest.json';
    // A stalled probe must not hang the retry chain: abort after a short deadline.
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      const probe = await fetch(probePath, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
      return probe.ok || probe.status === 304 || probe.status === 405;
    } finally {
      clearTimeout(deadline);
    }
  } catch {
    return false;
  }
}

export function teardownKioskWatchdog() {
  if (reloadTimer) {
    clearTimeout(reloadTimer);
    reloadTimer = null;
  }
  if (typeof window !== 'undefined') {
    if (onlineHandler) window.removeEventListener('online', onlineHandler);
    if (offlineHandler) window.removeEventListener('offline', offlineHandler);
  }
  onlineHandler = null;
  offlineHandler = null;
  activeToken = null;
  isInitialized = false;
}

export function initKioskWatchdog(onOnlineCallback) {
  if (typeof window === 'undefined') return () => {};
  if (isInitialized) return teardownKioskWatchdog;
  isInitialized = true;
  const token = {};
  activeToken = token;

  // 1. Off-hours scheduled daily soft reload (04:00 AM)
  const scheduleDailyMaintenance = () => {
    const now = new Date();
    const target = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      MAINTENANCE_HOUR,
      0,
      0,
      0
    );

    if (now >= target) {
      target.setDate(target.getDate() + 1);
    }

    const windowEnd = target.getTime() + MAINTENANCE_WINDOW_MS;
    const delayMs = target.getTime() - now.getTime();
    console.log(`[KioskWatchdog] Scheduled daily maintenance reload in ${Math.round(delayMs / 60000)} minutes.`);

    const executeReloadWhenSafe = async () => {
      const isSafe = await canSafelyReload();
      // Torn down (or re-initialised) while the probe was in flight: do nothing.
      if (activeToken !== token) return;
      if (!isSafe) {
        if (Date.now() + RETRY_MS < windowEnd) {
          console.warn('[KioskWatchdog] Scheduled reload deferred: display appears offline.');
          reloadTimer = setTimeout(executeReloadWhenSafe, RETRY_MS);
        } else {
          console.warn('[KioskWatchdog] Maintenance window closed while offline; trying again tomorrow.');
          scheduleDailyMaintenance();
        }
        return;
      }

      console.log('[KioskWatchdog] Executing scheduled 04:00 AM memory purge.');
      window.location.reload();
    };

    reloadTimer = setTimeout(executeReloadWhenSafe, delayMs);
  };

  scheduleDailyMaintenance();

  // 2. Connectivity event tracking & online recovery
  onlineHandler = () => {
    console.log('[KioskWatchdog] Network connection re-established.');
    window.dispatchEvent(new CustomEvent('kiosk:online'));
    if (typeof onOnlineCallback === 'function') {
      onOnlineCallback();
    }
  };

  offlineHandler = () => {
    console.warn('[KioskWatchdog] Network connection lost. Serving from local cache.');
    window.dispatchEvent(new CustomEvent('kiosk:offline'));
  };

  window.addEventListener('online', onlineHandler);
  window.addEventListener('offline', offlineHandler);

  return teardownKioskWatchdog;
}
