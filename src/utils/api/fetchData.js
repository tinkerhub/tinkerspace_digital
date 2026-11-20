const REQUEST_TIMEOUT_MS = 10000;
const MAX_CACHE_AGE_MS = 10 * 60 * 1000; // 10 min: "active" check-ins go stale fast

function getCacheKey(spaceId) {
  return spaceId ? `tinkerspace_cached_makers_${spaceId}` : 'tinkerspace_cached_makers';
}

function getCachedMakers(spaceId) {
  if (typeof window === 'undefined') return [];
  try {
    const key = getCacheKey(spaceId);
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);

    // Only the { timestamp, makers } format is trusted; a legacy raw array has no age, so drop it.
    if (!parsed || !Array.isArray(parsed.makers)) return [];
    const makers = parsed.makers;
    const timestamp = parsed.timestamp || 0;

    if (!timestamp || Date.now() - timestamp > MAX_CACHE_AGE_MS) {
      console.warn('[fetchData] Cached makers missing a timestamp or older than 10 min.');
      return [];
    }

    if (makers.length > 0) {
      console.warn('[fetchData] Serving cached active makers.');
    }
    return makers;
  } catch (e) {
    console.warn('[fetchData] Failed to parse cached makers:', e);
    return [];
  }
}

export const fetchData = async (spaceId) => {
  const API_URL = process.env.REACT_APP_API_BASE_URL;

  if (!API_URL) {
    console.warn('[fetchData] REACT_APP_API_BASE_URL is not set.');
    return getCachedMakers(spaceId);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const query = spaceId ? `?space_id=${encodeURIComponent(spaceId)}` : '';
    const response = await fetch(`${API_URL}/checkin/active${query}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
      credentials: 'same-origin',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      throw new Error('Response is not JSON.');
    }

    const data = await response.json();
    if (Array.isArray(data)) {
      if (typeof window !== 'undefined') {
        try {
          const cacheKey = getCacheKey(spaceId);
          localStorage.setItem(
            cacheKey,
            JSON.stringify({ timestamp: Date.now(), makers: data })
          );
        } catch (e) {
          // Ignore quota errors
        }
      }
      return data;
    }

    console.warn('[fetchData] API returned non-array payload:', data);
    return getCachedMakers(spaceId);
  } catch (error) {
    if (error.name === 'AbortError') {
      console.error(`[fetchData] Request timed out after ${REQUEST_TIMEOUT_MS}ms`);
    } else {
      console.error('[fetchData] Error fetching data:', error.message);
    }
    return getCachedMakers(spaceId);
  } finally {
    // Keep the deadline active through response.json() so a stalled body also aborts.
    clearTimeout(timeoutId);
  }
};
