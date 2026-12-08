// Pure rules for the check-embed function, kept apart so Node can test them.

// Would a browser refuse to show a page with these headers inside `appOrigin`?
export function isBlocked(xFrameOptions, csp, appOrigin) {
  const app = new URL(appOrigin);
  const allows = (source) => {
    if (source === '*' || source === app.protocol || source === app.origin) return true;
    const wildcard = source.match(/^(?:https?:\/\/)?\*\.(.+)$/);
    if (wildcard) return app.hostname.endsWith(`.${wildcard[1]}`);
    return source === app.host;
  };

  // frame-ancestors, when present, overrides X-Frame-Options. Several CSP
  // headers arrive joined by commas, and every one of them must allow us.
  const lists = (csp || '')
    .toLowerCase()
    .split(',')
    .flatMap((policy) => policy.split(';'))
    .map((directive) => directive.trim().split(/\s+/))
    .filter(([name]) => name === 'frame-ancestors');
  if (lists.length) return !lists.every(([, ...sources]) => sources.some(allows));

  return /deny|sameorigin/i.test(xFrameOptions || '');
}

export function isPrivateAddress(ip) {
  const v4 = ip.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  // IPv6: only global unicast (2000::/3) is public.
  return !/^[23][0-9a-f]{3}:/i.test(ip);
}
