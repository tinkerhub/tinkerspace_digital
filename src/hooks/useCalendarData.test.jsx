import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render } from 'preact';
import { act } from 'preact/test-utils';

vi.mock('../utils/api/fetchCalendar', () => ({ fetchCalendarDisplay: vi.fn() }));

import { fetchCalendarDisplay } from '../utils/api/fetchCalendar';
import useCalendarData from './useCalendarData';

const display = (id) => ({
  live_event: null,
  upcoming_events: [],
  calendar: [{ id }],
  generated_at: new Date().toISOString(),
  api_version: null,
});

// Each call to the mocked fetch returns a promise the test resolves by hand.
function deferredFetch() {
  const calls = [];
  fetchCalendarDisplay.mockImplementation((spaceId) => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    calls.push({ spaceId, resolve });
    return promise;
  });
  return calls;
}

describe('useCalendarData request ownership', () => {
  let latest;
  let container;

  function Probe({ spaceId }) {
    latest = useCalendarData(spaceId);
    return null;
  }

  const mount = async (spaceId) => {
    await act(async () => {
      render(<Probe spaceId={spaceId} />, container);
    });
  };

  beforeEach(() => {
    fetchCalendarDisplay.mockReset();
    container = document.createElement('div');
    latest = undefined;
  });

  afterEach(async () => {
    // Unmount so listeners/intervals from this test don't leak into the next one.
    await act(async () => {
      render(null, container);
    });
  });

  it('ignores a late response for the previous space and still fetches the new one', async () => {
    const calls = deferredFetch();

    await mount(1);
    expect(calls.map((c) => c.spaceId)).toEqual([1]);

    // Space changes while the space-1 request is still in flight: space 2 must not be skipped.
    await mount(2);
    expect(calls.map((c) => c.spaceId)).toEqual([1, 2]);

    await act(async () => calls[1].resolve(display('space-2')));
    expect(latest.calendarEvents.map((e) => e.id)).toEqual(['space-2']);

    // The stale space-1 response arrives afterwards and must not overwrite it.
    await act(async () => calls[0].resolve(display('space-1')));
    expect(latest.calendarEvents.map((e) => e.id)).toEqual(['space-2']);
  });

  it('keeps showing the loading state until the current space answers', async () => {
    const calls = deferredFetch();

    await mount(1);
    await mount(2);
    await act(async () => calls[0].resolve(display('space-1'))); // stale
    expect(latest.isInitialLoad).toBe(true);

    await act(async () => calls[1].resolve(display('space-2')));
    expect(latest.isInitialLoad).toBe(false);
  });

  it('deduplicates concurrent refreshes for the same space', async () => {
    const calls = deferredFetch();

    await mount(1);
    await act(async () => {
      window.dispatchEvent(new Event('kiosk:online'));
      window.dispatchEvent(new Event('kiosk:online'));
    });
    expect(calls).toHaveLength(1);

    await act(async () => calls[0].resolve(display('space-1')));

    // Once the request has finished, a reconnect triggers a fresh fetch.
    await act(async () => {
      window.dispatchEvent(new Event('kiosk:online'));
    });
    expect(calls).toHaveLength(2);
  });
});
