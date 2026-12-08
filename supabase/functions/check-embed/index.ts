// Tells the admin dashboard whether a website allows being shown in an iframe.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { isBlocked, isPrivateAddress } from './headers.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

// ponytail: resolves, then fetches by name, so DNS rebinding is not covered.
// Only admins can call this; pin the address if that ever changes.
async function assertPublic(url: URL) {
  if (url.protocol !== 'https:') throw new Error('Only https links are allowed');
  const host = url.hostname;
  if (host.startsWith('[') || /^[\d.]+$/.test(host)) throw new Error('Use a domain name, not an IP address');
  const results = await Promise.allSettled([Deno.resolveDns(host, 'A'), Deno.resolveDns(host, 'AAAA')]);
  const addresses = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  if (!addresses.length || addresses.some(isPrivateAddress)) throw new Error('Host is not a public website');
}

async function fetchPage(start: string) {
  let url = new URL(start);
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(url);
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    await res.body?.cancel();
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) return res;
    url = new URL(location, url);
  }
  throw new Error('Too many redirects');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: isAdmin } = await client.rpc('is_admin');
  if (!isAdmin) return reply({ error: 'Not allowed' }, 403);

  try {
    const { url, appOrigin } = await req.json();
    const res = await fetchPage(url);
    if (!res.ok) return reply({ ok: false, reason: `The site answered with HTTP ${res.status}` });
    const blocked = isBlocked(
      res.headers.get('x-frame-options'),
      res.headers.get('content-security-policy'),
      appOrigin
    );
    return reply({ ok: !blocked, blocked });
  } catch (error) {
    return reply({ ok: false, reason: (error as Error).message });
  }
});
