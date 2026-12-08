// Run: node --test supabase/functions/check-embed/headers.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { isBlocked, isPrivateAddress } from './headers.mjs';

const app = 'https://tinkerspace-display.netlify.app';

test('frame headers', () => {
  assert.equal(isBlocked(null, null, app), false);
  assert.equal(isBlocked('DENY', null, app), true);
  assert.equal(isBlocked('SAMEORIGIN', null, app), true);
  assert.equal(isBlocked(null, "default-src 'self'; frame-ancestors 'self'", app), true);
  assert.equal(isBlocked(null, "frame-ancestors 'none'", app), true);
  assert.equal(isBlocked('DENY', 'frame-ancestors *', app), false);
  assert.equal(isBlocked(null, 'frame-ancestors https://*.netlify.app', app), false);
  assert.equal(isBlocked(null, "frame-ancestors *, frame-ancestors 'self'", app), true);
});

test('private addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1111']) {
    assert.equal(isPrivateAddress(ip), false, ip);
  }
});
