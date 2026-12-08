// Recommendation ranking for the autoplay radio.
//
// YouTube's automix is a decent raw pool but it happily mixes in karaoke,
// "1 hour loop" uploads and unrelated covers. These helpers keep the pool
// honest and rank what is left by how close it actually is to the seed track.

const NOISE = /\b(karaoke|instrumental|8d|slowed|reverb|nightcore|sped up|speed up|1 hour|hour loop|loop|mashup|tribute|tutorial|reaction|lesson|type beat|full album|shorts|ringtone|compilation|megamix|nonstop)\b/i;
const SOFT = /\b(live|remix|acoustic|cover|remaster(ed)?|edit|version|unplugged|demo)\b/i;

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

const primaryArtist = (artist) =>
  normalizeText(String(artist || '').split(/[,&/]|\bx\b|\band\b/i)[0]);

const artistTokens = (artist) => tokens(primaryArtist(artist));

export const isNoiseTrack = (track) => {
  if (!track) return true;
  const title = String(track.title || '');
  if (!title.trim()) return true;
  if (NOISE.test(title)) return true;
  const duration = Number(track.duration) || 0;
  // Shorts / snippets and hour-long mixes are almost never what someone wants queued.
  if (duration > 0 && duration < 45) return true;
  if (duration > 15 * 60) return true;
  return false;
};

/**
 * Rank a pool of candidate tracks against the seed track and recent session taste.
 * Returns deduped tracks, strongest match first, with artist spacing and per-artist
 * caps so the autoplay radio stays varied instead of looping one artist.
 */
export const rankRecommendations = (seed, pool, options = {}) => {
  const {
    excludeIds = new Set(),
    excludeKeys = new Set(),
    recentTracks = [],
    skippedArtists = new Set(),
    limit = 20,
    maxPerArtist = 2,
    allowNoise = false,
  } = options;
  if (!seed || !Array.isArray(pool)) return [];

  const seedArtist = artistTokens(seed.artist);
  const seedPrimary = primaryArtist(seed.artist);
  const seedTitle = tokens(seed.title);
  const seedAlbum = normalizeText(seed.album);
  const seedDuration = Number(seed.duration) || 0;

  // Build session taste profile from recent listening history (excluding current seed).
  const tasteArtists = new Map();
  const recentArtistCount = new Map();
  const sessionSlice = recentTracks.slice(0, 15);
  sessionSlice.forEach((t, idx) => {
    const a = primaryArtist(t?.artist);
    if (!a) return;
    const recencyWeight = (sessionSlice.length - idx) / sessionSlice.length;
    tasteArtists.set(a, (tasteArtists.get(a) || 0) + recencyWeight);
    if (idx < 6) recentArtistCount.set(a, (recentArtistCount.get(a) || 0) + 1);
  });

  const seen = new Set(excludeKeys);
  const ranked = [];

  for (let poolIndex = 0; poolIndex < pool.length; poolIndex += 1) {
    const item = pool[poolIndex];
    if (!item?.id || excludeIds.has(item.id)) continue;
    if (!allowNoise && isNoiseTrack(item)) continue;
    const key = trackKey(item);
    if (seen.has(key)) continue;
    seen.add(key);

    let score = 0;
    const itemPrimary = primaryArtist(item.artist);
    const itemArtist = artistTokens(item.artist);

    // 1. Upstream automix rank signal: earlier YT automix results are closer in audio/session graph.
    score += Math.max(0, 2.2 - poolIndex * 0.08);

    // 2. Artist affinity with seed, tempered so same-artist tracks don't drown discovery.
    const artistMatch = overlap(seedArtist, itemArtist);
    if (artistMatch > 0) score += artistMatch * 2.6;
    if (itemPrimary && itemPrimary === seedPrimary) score += 0.9;

    // 3. Session taste bonus (artists user listened to earlier) vs fatigue penalty (played just now).
    if (itemPrimary && tasteArtists.has(itemPrimary) && itemPrimary !== seedPrimary) {
      score += Math.min(2.0, tasteArtists.get(itemPrimary) * 0.9);
    }
    const recentPlays = recentArtistCount.get(itemPrimary) || 0;
    if (recentPlays >= 2) score -= recentPlays * 1.1;

    // 4. Skipped artist penalty: user explicitly skipped this artist in this session.
    if (itemPrimary && skippedArtists.has(itemPrimary)) score -= 4.0;

    // 5. Title / album context (avoid near-identical duplicate titles of same song).
    const titleMatch = overlap(seedTitle, tokens(item.title));
    if (titleMatch >= 0.85 && itemPrimary === seedPrimary) {
      score -= 3.5; // likely alternate version of the exact track just played
    } else {
      score += titleMatch * 0.8;
    }

    if (seedAlbum && normalizeText(item.album) === seedAlbum) score += 0.5;

    const titleStr = String(item.title || '');
    if (NOISE.test(titleStr)) score -= 6;
    if (SOFT.test(titleStr)) score -= 1.2;

    if (seedDuration > 0 && Number(item.duration) > 0) {
      const ratio = Number(item.duration) / seedDuration;
      if (ratio > 0.5 && ratio < 2.0) score += 0.6;
    }

    ranked.push({ item, score, artistKey: itemPrimary || 'unknown' });
  }

  const byScore = ranked.sort((a, b) => b.score - a.score);

  // Interleave artists with a 2-track cooldown window and per-artist cap.
  const buckets = new Map();
  for (const entry of byScore) {
    const key = entry.artistKey;
    if (!buckets.has(key)) buckets.set(key, []);
    if (buckets.get(key).length < maxPerArtist) buckets.get(key).push(entry);
  }

  const out = [];
  const recentWindow = seedPrimary ? [seedPrimary] : [];
  while (out.length < limit && buckets.size > 0) {
    const keys = [...buckets.keys()];
    // Prefer an artist not in the last 2 picks, then not equal to immediate previous, else best available.
    const pickKey =
      keys.find((k) => !recentWindow.includes(k)) ??
      keys.find((k) => k !== recentWindow[recentWindow.length - 1]) ??
      keys[0];
    const bucket = buckets.get(pickKey);
    const entry = bucket.shift();
    if (!entry) {
      buckets.delete(pickKey);
      continue;
    }
    if (bucket.length === 0) buckets.delete(pickKey);
    out.push(entry.item);
    recentWindow.push(pickKey);
    if (recentWindow.length > 2) recentWindow.shift();
  }

  return out;
};
