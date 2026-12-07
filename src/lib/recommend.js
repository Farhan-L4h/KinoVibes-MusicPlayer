// Recommendation ranking for the autoplay radio.
//
// YouTube's automix is a decent raw pool but it happily mixes in karaoke,
// "1 hour loop" uploads and unrelated covers. These helpers keep the pool
// honest and rank what is left by how close it actually is to the seed track.

const NOISE = /\b(karaoke|instrumental|8d|slowed|reverb|nightcore|sped up|speed up|1 hour|hour loop|loop|mashup|tribute|tutorial|reaction|lesson|type beat|full album)\b/i;
const SOFT = /\b(live|remix|acoustic|cover|remaster(ed)?|edit|version)\b/i;

export const normalizeText = (value) =>
  String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\((?:feat|ft|with)\.?[^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(feat|ft|prod)\.?\b.*$/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const STOP_WORDS = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'my', 'me', 'you', 'i']);

const tokens = (value) =>
  new Set(normalizeText(value).split(' ').filter((w) => w.length > 1 && !STOP_WORDS.has(w)));

export const trackKey = (track) =>
  `${normalizeText(track?.title)}|${normalizeText(track?.artist)}`;

const overlap = (a, b) => {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / Math.min(a.size, b.size);
};

const artistTokens = (artist) => tokens(String(artist || '').split(',')[0]);

export const isNoiseTrack = (track) => {
  if (!track) return true;
  const title = String(track.title || '');
  if (!title.trim()) return true;
  if (NOISE.test(title)) return true;
  const duration = Number(track.duration) || 0;
  // Shorts / snippets are almost never what someone wants queued.
  if (duration > 0 && duration < 30) return true;
  if (duration > 20 * 60) return true;
  return false;
};

/**
 * Rank a pool of candidate tracks against the seed track.
 * Returns deduped tracks, strongest match first, never repeating an artist
 * back-to-back so the queue does not feel like one artist on loop.
 */
export const rankRecommendations = (seed, pool, options = {}) => {
  const { excludeIds = new Set(), excludeKeys = new Set(), limit = 20, allowNoise = false } = options;
  if (!seed || !Array.isArray(pool)) return [];

  const seedArtist = artistTokens(seed.artist);
  const seedTitle = tokens(seed.title);
  const seedAlbum = normalizeText(seed.album);
  const seedDuration = Number(seed.duration) || 0;

  const seen = new Set(excludeKeys);
  const ranked = [];

  for (const item of pool) {
    if (!item?.id || excludeIds.has(item.id)) continue;
    if (!allowNoise && isNoiseTrack(item)) continue;
    const key = trackKey(item);
    if (seen.has(key)) continue;
    seen.add(key);

    let score = 0;
    const itemArtist = artistTokens(item.artist);
    const artistMatch = overlap(seedArtist, itemArtist);
    if (artistMatch > 0) score += artistMatch * 4;
    if (normalizeText(item.artist) && normalizeText(item.artist) === normalizeText(seed.artist)) score += 1.5;

    const titleMatch = overlap(seedTitle, tokens(item.title));
    score += titleMatch * 1.2;

    if (seedAlbum && normalizeText(item.album) === seedAlbum) score += 0.6;

    const noise = NOISE.test(String(item.title || ''));
    if (noise) score -= 6;
    if (SOFT.test(String(item.title || ''))) score -= 1;

    if (seedDuration > 0 && Number(item.duration) > 0) {
      const ratio = Number(item.duration) / seedDuration;
      if (ratio > 0.45 && ratio < 2.2) score += 0.5;
    }

    ranked.push({ item, score, artistKey: normalizeText(item.artist) });
  }

  const byScore = ranked.sort((a, b) => b.score - a.score);

  // Interleave artists: take the best remaining track whose artist differs from
  // the previous pick, then fall back to whatever is left.
  const buckets = new Map();
  for (const entry of byScore) {
    const key = entry.artistKey || 'unknown';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(entry);
  }

  const out = [];
  let previousArtist = normalizeText(seed.artist);
  while (out.length < limit && buckets.size > 0) {
    const keys = [...buckets.keys()];
    const pickKey = keys.find((k) => k !== previousArtist) ?? keys[0];
    const bucket = buckets.get(pickKey);
    const entry = bucket.shift();
    if (!entry) {
      buckets.delete(pickKey);
      continue;
    }
    if (bucket.length === 0) buckets.delete(pickKey);
    out.push(entry.item);
    previousArtist = pickKey;
  }

  return out;
};
