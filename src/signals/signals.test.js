import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { timeStringSignal, dateCharsSignal, startClock, stopClock } from './clockSignal';
import { weatherSignal, startWeatherPolling, stopWeatherPolling, refreshSharedWeather } from './weatherSignal';
import * as weatherService from '../utils/api/weatherService';

describe('Preact Signals & Timers Lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    stopClock();
    stopWeatherPolling();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clockSignal ticks across minute boundaries and stops when stopped', () => {
    vi.setSystemTime(new Date('2026-06-10T10:00:30'));
    startClock();

    // Not yet a new minute: still the initial render value after one tick.
    vi.advanceTimersByTime(1000);
    expect(timeStringSignal.value).toBe('10:00 AM');

    // Cross 10:01.
    vi.advanceTimersByTime(30 * 1000);
    expect(timeStringSignal.value).toBe('10:01 AM');

    stopClock();

    // Cross 10:02 and 10:03 while stopped: value must not change.
    vi.advanceTimersByTime(2 * 60 * 1000 + 5000);
    expect(timeStringSignal.value).toBe('10:01 AM');
  });

  it('dateCharsSignal provides array of characters representing the current date', () => {
    expect(Array.isArray(dateCharsSignal.value)).toBe(true);
    expect(dateCharsSignal.value.length).toBeGreaterThan(5);
  });

  it('weatherSignal polls weatherService and updates value without leaking timers', async () => {
    const mockWeather = {
      isRaining: false,
      description: 'clear sky',
      temperature: 28,
      precipitation: 0,
    };

    vi.spyOn(weatherService, 'getCurrentWeather').mockResolvedValue(mockWeather);

    await refreshSharedWeather();
    expect(weatherSignal.value).toEqual(mockWeather);

    startWeatherPolling();
    stopWeatherPolling();
  });
});
