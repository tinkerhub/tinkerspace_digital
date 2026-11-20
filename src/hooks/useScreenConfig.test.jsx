import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render } from 'preact';
import { act } from 'preact/test-utils';

const mock = vi.hoisted(() => ({
  existingRow: null,
  screenCallback: null,
  releaseHeartbeat: null,
  supabase: null,
}));

vi.mock('../lib/supabaseClient', () => {
  const channel = {
    on: vi.fn((type, filter, cb) => {
      if (filter.table === 'screens') mock.screenCallback = cb;
      return channel;
    }),
    subscribe: vi.fn(() => channel),
  };
  mock.supabase = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(),
    from: vi.fn((table) =>
      table === 'screens'
        ? {
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mock.existingRow }) }) }),
            // The heartbeat stays pending until the test releases it.
            update: () => ({
              eq: () => new Promise((resolve) => { mock.releaseHeartbeat = () => resolve({}); }),
            }),
          }
        : { select: () => ({ single: async () => ({ data: null }) }) }
    ),
  };
  return { supabase: mock.supabase };
});

import useScreenConfig from './useScreenConfig';

describe('useScreenConfig initial snapshot vs realtime updates', () => {
  let latest;
  let container;

  function Probe() {
    latest = useScreenConfig();
    return null;
  }

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    mock.existingRow = { id: 'screen-1', status: 'unclaimed', space_id: null };
    mock.screenCallback = null;
    mock.releaseHeartbeat = null;
  });

  afterEach(async () => {
    await act(async () => {
      render(null, container);
    });
  });

  it('applies the initial snapshot when no realtime update has arrived', async () => {
    await act(async () => {
      render(<Probe />, container);
    });
    await act(async () => mock.releaseHeartbeat());

    expect(latest.status).toBe('unclaimed');
  });

  it('does not let the older snapshot overwrite a realtime update that arrived during the heartbeat', async () => {
    await act(async () => {
      render(<Probe />, container);
    });

    // Admin claims the screen while the heartbeat update is still in flight.
    await act(async () => {
      mock.screenCallback({ new: { id: 'screen-1', status: 'claimed', space_id: 2 } });
    });
    expect(latest.status).toBe('claimed');

    // The heartbeat finishes and the stale 'unclaimed' snapshot must be discarded.
    await act(async () => mock.releaseHeartbeat());

    expect(latest.status).toBe('claimed');
    expect(latest.spaceId).toBe(2);
  });
});
