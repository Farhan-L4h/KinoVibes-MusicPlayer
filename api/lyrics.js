import { json } from './_innertube.js';
import { limited } from './_limit.js';

const LRCLIB = 'https://lrclib.net/api';
const BETTER_LYRICS = 'https://lyrics-api.boidu.dev/getLyrics';
const UA = 'KinoVibe Music Player v1.0 (personal music player project)';

const fetchJson = async (url, timeoutMs = 9000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const parseTtmlTime = (raw) => {
  if (!raw) return 0;
  const s = String(raw).trim();
  const parts = s.split(':');
  if (parts.length === 1) return Math.round(parseFloat(parts[0]) * 1000) || 0;
  if (parts.length === 2) return Math.round((parseInt(parts[0], 10) * 60 + parseFloat(parts[1])) * 1000) || 0;
  if (parts.length === 3) {
    return Math.round((parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + parseFloat(parts[2])) * 1000) || 0;
  }
  return 0;
};

const decodeXml = (str) =>
  str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");

// Parse Apple Music / BetterLyrics TTML into structured lines with exact word/syllable timings.
const parseTtml = (ttml) => {
  if (!ttml || typeof ttml !== 'string') return null;
  const lines = [];
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pMatch;
  while ((pMatch = pRegex.exec(ttml))) {
    const attrs = pMatch[1];
    const inner = pMatch[2];
    const beginM = attrs.match(/\bbegin="([^"]+)"/i);
    const endM = attrs.match(/\bend="([^"]+)"/i);
    if (!beginM) continue;
    const timeMs = parseTtmlTime(beginM[1]);
    const endMs = endM ? parseTtmlTime(endM[1]) : null;

    // Extract word/syllable <span> elements while keeping trailing whitespace between spans
    // so syllables like <span...>may</span><span...>be</span> stay joined without a space.
    const spanRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>(\s*)/gi;
    const words = [];
    let sMatch;
    while ((sMatch = spanRegex.exec(inner))) {
      const sAttrs = sMatch[1];
      if (/ttm:role="x-bg"/i.test(sAttrs)) continue; // skip background vocal wrapper if nested
      const sBegin = sAttrs.match(/\bbegin="([^"]+)"/i);
      const sEnd = sAttrs.match(/\bend="([^"]+)"/i);
      const text = decodeXml(sMatch[2].replace(/<[^>]+>/g, ''));
      if (!text) continue;
      if (sBegin) {
        const start = parseTtmlTime(sBegin[1]);
        const end = sEnd ? parseTtmlTime(sEnd[1]) : start + 250;
        words.push({
          text,
          startMs: start,
          endMs: Math.max(start + 80, end),
          spaceAfter: sMatch[3].length > 0,
        });
      }
    }

    if (words.length > 0) {
      const fullText = words.map((w, idx) => w.text + (w.spaceAfter && idx < words.length - 1 ? ' ' : '')).join('').trim();
      if (fullText) lines.push({ timeMs, endMs: endMs || words[words.length - 1].endMs, text: fullText, words });
    } else {
      const plain = decodeXml(inner.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      if (plain) lines.push({ timeMs, endMs, text: plain });
    }
  }
  if (!lines.length) return null;
  lines.sort((a, b) => a.timeMs - b.timeMs);
  return lines;
};

const fetchBetterLyrics = async (title, artist, album, duration) => {
  const params = new URLSearchParams({ s: title, a: artist });
  if (album) params.set('al', album);
  if (duration > 0) params.set('d', String(duration));
  const data = await fetchJson(`${BETTER_LYRICS}?${params}`, 6500);
  if (!data?.ttml) return null;
  return parseTtml(data.ttml);
};

const pickBest = (results, duration) => {
  if (!Array.isArray(results) || results.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const r of results) {
    if (!r?.syncedLyrics && !r?.plainLyrics) continue;
    let score = 0;
    if (r.syncedLyrics) score += 4;
    if (duration > 0 && r.duration > 0) {
      const diff = Math.abs(r.duration - duration);
      if (diff <= 3) score += 3;
      else if (diff <= 10) score += 1;
      else if (diff > 30) score -= 4;
    }
    if (r.instrumental) score -= 2;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best;
};

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (limited(req, res, 120)) return;

  const url = new URL(req.url, 'http://localhost');
  const title = (url.searchParams.get('title') || '').trim().slice(0, 200);
  const artist = (url.searchParams.get('artist') || '').trim().slice(0, 200);
  const album = (url.searchParams.get('album') || '').trim().slice(0, 200);
  const duration = Math.max(0, parseInt(url.searchParams.get('duration') || '0', 10) || 0);

  if (!title || !artist) return json(res, 400, { error: 'Parameter title dan artist wajib diisi' });

  try {
    const exactParams = new URLSearchParams({ track_name: title, artist_name: artist });
    if (album) exactParams.set('album_name', album);
    if (duration > 0) exactParams.set('duration', String(duration));

    // Fetch BetterLyrics (word-by-word TTML) and LRCLIB in parallel for low latency.
    const [wordLines, exactMatch] = await Promise.all([
      fetchBetterLyrics(title, artist, album, duration),
      fetchJson(`${LRCLIB}/get?${exactParams}`),
    ]);

    if (wordLines?.length) {
      return json(
        res,
        200,
        {
          wordSyncedLines: wordLines,
          syncedLyrics: exactMatch?.syncedLyrics || null,
          plainLyrics: exactMatch?.plainLyrics || wordLines.map((l) => l.text).join('\n'),
          trackName: exactMatch?.trackName || title,
          artistName: exactMatch?.artistName || artist,
          albumName: exactMatch?.albumName || album || null,
          duration: exactMatch?.duration || duration || null,
          instrumental: false,
          provider: 'betterlyrics',
        },
        'public, max-age=3600, s-maxage=86400'
      );
    }

    let match = exactMatch;
    if (!match?.syncedLyrics && !match?.plainLyrics) {
      const searchParams = new URLSearchParams({ track_name: title, artist_name: artist });
      const results = await fetchJson(`${LRCLIB}/search?${searchParams}`);
      match = pickBest(results, duration);
    }
    if (!match?.syncedLyrics && !match?.plainLyrics && album) {
      const searchParams = new URLSearchParams({ q: `${title} ${artist}` });
      const results = await fetchJson(`${LRCLIB}/search?${searchParams}`);
      match = pickBest(results, duration);
    }

    if (!match) return json(res, 404, { error: 'Lirik tidak ditemukan' });

    return json(
      res,
      200,
      {
        syncedLyrics: match.syncedLyrics || null,
        plainLyrics: match.plainLyrics || null,
        trackName: match.trackName || title,
        artistName: match.artistName || artist,
        albumName: match.albumName || album || null,
        duration: match.duration || duration || null,
        instrumental: !!match.instrumental,
        provider: 'lrclib',
      },
      'public, max-age=3600, s-maxage=86400'
    );
  } catch (err) {
    console.error('lyrics error:', err?.message || err);
    return json(res, 502, { error: 'Layanan lirik sedang tidak tersedia' });
  }
}