import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchCalendarDisplay } from './fetchCalendar';

const HOUR = 60 * 60 * 1000;
const NOON = new Date('2026-06-10T12:00:00');

const event = (id, startOffsetMs, durationMs, extra = {}) => ({
  id,
  name: `Event ${id}`,
  startDate: new Date(NOON.getTime() + startOffsetMs).toISOString(),
  endDate: new Date(NOON.getTime() + startOffsetMs + durationMs).toISOString(),
  type: 'workshop',
  spaceId: 1,
  status: 'published',
  ...extra,
});

const okResponse = (data) => ({
  ok: true,
  headers: { get: () => 'application/json' },
  json: async () => ({ status: 'success', data }),
});

describe('fetchCalendar API service', () => {
  const originalEnv = process.env;
  let mockStorage = {};

  const seedCache = (spaceId, events, cachedAt = new Date()) => {
    mockStorage[`tinkerspace_cached_calendar_${spaceId}`] = JSON.stringify({
      cached_at: cachedAt.toISOString(),
      events,
    });
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOON);
    mockStorage = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key) => mockStorage[key] ?? null),
      setItem: vi.fn((key, val) => { mockStorage[key] = String(val); }),
      removeItem: vi.fn((key) => { delete mockStorage[key]; }),
      clear: vi.fn(() => { mockStorage = {}; }),
    });
    vi.stubGlobal('fetch', vi.fn());
    process.env = { ...originalEnv, REACT_APP_API_BASE_URL: 'http://localhost:4010' };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    process.env = originalEnv;
  });

  it('caches only the requested space\'s raw events on a successful fetch', async () => {
    global.fetch.mockResolvedValue(
      okResponse([event('mine', HOUR, HOUR), event('other', HOUR, HOUR, { spaceId: 2 })])
    );

    const result = await fetchCalendarDisplay('1');
    expect(result.upcoming_events.map((e) => e.id)).toEqual(['mine']);

    const cached = JSON.parse(mockStorage['tinkerspace_cached_calendar_1']);
    expect(cached.events.map((e) => e.id)).toEqual(['mine']);
    expect(cached.cached_at).toBeDefined();
  });

  it('serves the cached calendar when the server returns HTTP 500', async () => {
    seedCache(1, [event('live', -10 * 60 * 1000, HOUR)]);
    global.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      headers: { get: () => 'application/json' },
    });

    const result = await fetchCalendarDisplay('1');
    expect(result.live_event?.id).toBe('live');
  });

  it('serves the cached calendar when a proxy returns an HTML error page (502/504)', async () => {
    seedCache(1, [event('live', -10 * 60 * 1000, HOUR)]);
    global.fetch.mockResolvedValue({
      ok: true,
      headers: { get: () => 'text/html' },
      text: async () => '<html>502 Bad Gateway</html>',
    });

    const result = await fetchCalendarDisplay('1');
    expect(result.live_event?.id).toBe('live');
  });

  it('reclassifies cached events against the current time: started becomes live, ended is dropped from live', async () => {
    // Cached at 12:00: "soon" starts in 10 min, "ending" is live until 12:30.
    seedCache(1, [event('soon', 10 * 60 * 1000, HOUR), event('ending', -HOUR, 1.5 * HOUR)]);
    global.fetch.mockRejectedValue(new Error('Network offline'));

    // Offline at 12:40: "ending" (11:00-12:30) is over, "soon" (12:10-13:10) is now live.
    vi.setSystemTime(new Date(NOON.getTime() + 40 * 60 * 1000));
    const result = await fetchCalendarDisplay('1');

    expect(result.live_event?.id).toBe('soon');
    expect(result.calendar.find((e) => e.id === 'ending')?.status).toBe('completed');
    expect(result.upcoming_events).toEqual([]);
  });

  it('does not serve another space\'s cached calendar', async () => {
    seedCache(1, [event('x', HOUR, HOUR)]);
    global.fetch.mockRejectedValue(new Error('Network offline'));

    const result = await fetchCalendarDisplay('2');
    expect(result.calendar).toEqual([]);
    expect(result.generated_at).toBeNull();
  });

  it('expires the cache after 72 hours and returns the fallback payload', async () => {
    seedCache(1, [event('old', HOUR, HOUR)], new Date(NOON.getTime() - 75 * HOUR));
    global.fetch.mockRejectedValue(new Error('Network offline'));

    const result = await fetchCalendarDisplay('1');
    expect(result.generated_at).toBeNull();
    expect(result.calendar).toEqual([]);
  });

  it('ignores a cache entry in the old display-snapshot format', async () => {
    mockStorage['tinkerspace_cached_calendar_1'] = JSON.stringify({
      live_event: null, upcoming_events: [], calendar: [{ id: 'x' }],
      generated_at: NOON.toISOString(), api_version: null,
    });
    global.fetch.mockRejectedValue(new Error('Network offline'));

    const result = await fetchCalendarDisplay('1');
    expect(result.generated_at).toBeNull();
  });

  it('returns fallback immediately when spaceId is null or undefined without a network call', async () => {
    const result = await fetchCalendarDisplay(null);
    expect(result.generated_at).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
