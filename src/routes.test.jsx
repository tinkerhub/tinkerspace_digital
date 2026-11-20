import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { Router } from 'wouter-preact';
import { memoryLocation } from 'wouter-preact/memory-location';

// Stub the heavy pages; the route table itself is the real production one.
vi.mock('./App', () => ({ default: () => <div id="page">root</div> }));
vi.mock('./pages/admin/AdminApp', () => ({ default: () => <div id="page">admin</div> }));

import AppRoutes from './AppRoutes';

describe('Production route table', () => {
  async function renderAt(path) {
    const { hook } = memoryLocation({ path });
    const container = document.createElement('div');
    await act(async () => {
      render(
        <Router hook={hook}>
          <AppRoutes />
        </Router>,
        container
      );
      // let the lazy AdminApp chunk resolve
      await new Promise((r) => setTimeout(r, 0));
    });
    return container.querySelector('#page')?.textContent;
  }

  it('renders the kiosk at /', async () => {
    expect(await renderAt('/')).toBe('root');
  });

  it.each(['/admin', '/admin/', '/admin/login', '/admin/settings', '/admin/screens/abc', '/admin/configure/details'])(
    'routes %s to the admin app',
    async (path) => {
      expect(await renderAt(path)).toBe('admin');
    }
  );

  it('redirects unknown paths to the kiosk at /', async () => {
    expect(await renderAt('/unknown')).toBe('root');
    expect(await renderAt('/administrator')).toBe('root');
  });
});
