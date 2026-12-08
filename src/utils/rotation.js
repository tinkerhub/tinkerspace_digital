export const MAX_LINKS_PER_SPACE = 5; // every link stays loaded, so cap TV memory

// The view after `current` in the rotation; the first one if `current` is gone.
export function nextView(keys, current) {
  return keys[(keys.indexOf(current) + 1) % keys.length];
}

// YouTube refuses its watch pages inside iframes; its embed pages are allowed.
export function toEmbedUrl(raw) {
  const url = new URL(raw.trim());
  const host = url.hostname.replace(/^(www|m)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'youtube.com') {
    id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|live)\/([^/]+)/)?.[1];
  }
  if (!id || !/^[\w-]+$/.test(id)) return url.href;
  return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}`;
}

// True if saving `candidate` would give some space too many enabled links.
export function exceedsLinkLimit(slides, spaces, candidate) {
  if (!candidate.enabled) return false;
  const enabled = [...slides.filter((s) => s.enabled && s.id !== candidate.id), candidate];
  return spaces
    .filter((space) => candidate.space_id === null || candidate.space_id === space.id)
    .some((space) => enabled.filter((s) => s.space_id === null || s.space_id === space.id).length > MAX_LINKS_PER_SPACE);
}
