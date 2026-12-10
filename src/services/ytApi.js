const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

// One controller per distinct request key. A shared global controller used to
// abort the main result list whenever the suggestion box fired its own search,
// which is why results sometimes vanished mid-typing.
const controllers = new Map();

const cached = (key) => {
  for (const [id, entry] of cache) {
    if (entry.expiresAt <= Date.now()) cache.delete(id);
  }
  const hit = cache.get(key);
  if (!hit) return null;
  cache.delete(key);
  cache.set(key, hit);
  return hit.value;
};

const remember = (key, value) => {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL });
  while (cache.size > MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
  return value;
};

const beginRequest = (key) => {
  controllers.get(key)?.abort();
  const controller = new AbortController();
  controllers.set(key, controller);
  return controller;
};

const endRequest = (key, controller) => {
  if (controllers.get(key) === controller) controllers.delete(key);
};

const requestJson = async (url, controller, signal) => {
  const abort = () => controller.abort(signal.reason);
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => controller.abort(new DOMException('YouTube request timeout', 'TimeoutError')), 12_000);
  try {
    if (controller.signal.aborted) throw controller.signal.reason;
    const res = await fetch(url, { signal: controller.signal });
    const body = await res.json();
    if (controller.signal.aborted) throw controller.signal.reason;
    return { res, body };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
};

const normalize = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Duplicate rows (same video twice, or the same song uploaded under two ids)
// make the result list look broken. Keep the first occurrence.
export const dedupeItems = (items) => {
  const seenIds = new Set();
  const seenSongs = new Set();
  const out = [];
  for (const item of items || []) {
    if (!item) continue;
    if (item.videoId) {
      if (seenIds.has(item.videoId)) continue;
      seenIds.add(item.videoId);
    }
    if (item.type === 'song' || item.type === 'video') {
      const key = `${normalize(item.title)}|${normalize(item.artist)}`;
      if (key.trim() !== '|' && seenSongs.has(key)) continue;
      seenSongs.add(key);
    }
    out.push(item);
  }
  return out;
};

// Full-res 16:9 video frame; object-cover crops it to a clean square poster.
export const ytArt = (videoId) => (videoId ? `https://i.ytimg.com/vi/${videoId}/hq720.jpg` : null);

export const ytItemToTrack = (item) => ({
  id: `yt:${item.videoId}`,
  source: 'youtube',
  videoId: item.videoId,
  title: item.title,
  artist: item.artist || 'Unknown Artist',
  album: item.album || null,
  duration: item.duration || 0,
  albumArt: ytArt(item.videoId) || item.thumbnail || null,
  audioUrl: null,
});

export const searchYouTube = async (query, type = 'song', limit = 20, { signal, scope = 'search' } = {}) => {
  if (signal?.aborted) throw signal.reason;
  const cacheKey = `search:${type}:${query}:${limit}`;
  const reqKey = scope;
  const hit = cached(cacheKey);
  if (hit) {
    controllers.get(reqKey)?.abort();
    controllers.delete(reqKey);
    return hit;
  }

  let controller = beginRequest(reqKey);
  try {
    const params = new URLSearchParams({ q: query, type, limit: String(limit) });
    let res, body;
    try {
      ({ res, body } = await requestJson(`/api/yt-search?${params}`, controller, signal));
    } catch (err) {
      // A cold server can pass the 12s timeout; one retry reaches the warm function.
      if (err?.name !== 'TimeoutError' || signal?.aborted) throw err;
      controller = beginRequest(reqKey);
      ({ res, body } = await requestJson(`/api/yt-search?${params}`, controller, signal));
    }
    if (controller.signal.aborted) throw controller.signal.reason;
    if (!res.ok) throw new Error(body.error || 'Pencarian YouTube gagal.');
    return remember(cacheKey, dedupeItems(body.items || []));
  } finally {
    endRequest(reqKey, controller);
  }
};

export const suggestYouTube = async (query, { signal } = {}) => {
  if (signal?.aborted) throw signal.reason;
  const reqKey = 'suggest';
  if (!query || query.length < 2) {
    controllers.get(reqKey)?.abort();
    controllers.delete(reqKey);
    return [];
  }
  const cacheKey = `suggest:${query}`;
  const hit = cached(cacheKey);
  if (hit) {
    controllers.get(reqKey)?.abort();
    controllers.delete(reqKey);
    return hit;
  }

  const controller = beginRequest(reqKey);
  try {
    const { res, body } = await requestJson(`/api/yt-suggest?q=${encodeURIComponent(query)}`, controller, signal);
    if (controller.signal.aborted) throw controller.signal.reason;
    if (!res.ok) return [];
    return remember(cacheKey, body.suggestions || []);
  } finally {
    endRequest(reqKey, controller);
  }
};

// Related / automix radio for a YouTube video — powers autoplay + Up Next.
export const getRelatedYouTube = async (videoId, { signal, limit = 40 } = {}) => {
  if (!videoId) return [];
  const key = `related:${videoId}:${limit}`;
  const hit = cached(key);
  if (hit) return hit;

  const controller = beginRequest(key);
  try {
    const params = new URLSearchParams({ videoId, limit: String(limit) });
    const { res, body } = await requestJson(`/api/yt-related?${params}`, controller, signal);
    if (controller.signal.aborted) throw controller.signal.reason;
    if (!res.ok) return [];
    return remember(key, dedupeItems(body.items || []).map(ytItemToTrack));
  } finally {
    endRequest(key, controller);
  }
};

// Radio seed for personal uploads (no videoId): search by title+artist using a
// dedicated key so autoplay prefetch never touches an active user search.
export const getRelatedByQuery = async (query, { signal, limit = 30 } = {}) => {
  if (!query || query.trim().length < 2) return [];
  const key = `radio:${query}:${limit}`;
  const hit = cached(key);
  if (hit) return hit;

  const controller = beginRequest(key);
  try {
    const params = new URLSearchParams({ q: query, type: 'song', limit: String(limit) });
    const { res, body } = await requestJson(`/api/yt-search?${params}`, controller, signal);
    if (controller.signal.aborted) throw controller.signal.reason;
    if (!res.ok) return [];
    return remember(key, dedupeItems(body.items || []).map(ytItemToTrack));
  } finally {
    endRequest(key, controller);
  }
};

// Import a public YouTube / YouTube Music playlist by URL or id (no login).
export const importYouTubePlaylist = async (list, { signal, limit = 100 } = {}) => {
  const controller = new AbortController();
  const params = new URLSearchParams({ list, limit: String(limit) });
  const { res, body } = await requestJson(`/api/yt-playlist?${params}`, controller, signal);
  if (controller.signal.aborted) throw controller.signal.reason;
  if (!res.ok) throw new Error(body.error || 'Gagal mengimpor playlist.');
  return { title: body.title || 'Playlist YouTube', items: dedupeItems(body.items || []).map(ytItemToTrack) };
};
