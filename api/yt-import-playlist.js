import { json, isConfigured, requireUser, loadAccount, accessTokenFor, youtubeApi } from './_youtube.js';

const mapItem = (entry) => {
  const snippet = entry.snippet || {};
  const videoId = snippet.resourceId?.videoId || entry.contentDetails?.videoId;
  if (!videoId) return null;
  const thumbs = snippet.thumbnails || {};
  return {
    videoId,
    title: snippet.title || 'Tanpa judul',
    artist: snippet.videoOwnerChannelTitle || '',
    thumbnail: thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || null,
    duration: 0,
  };
};

// Playlist ids starting with "LL" are the liked-music list, "WL" watch later.
// Read-only: results are played in the app, never copied into the database.
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!isConfigured()) return json(res, 503, { error: 'Integrasi YouTube belum disiapkan di server.' });

  const url = new URL(req.url, 'http://localhost');
  const playlistId = (url.searchParams.get('id') || '').trim();
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '100', 10) || 100, 1), 200);
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(playlistId)) return json(res, 400, { error: 'ID playlist tidak valid.' });

  try {
    const user = await requireUser(req);
    const account = await loadAccount(user.id);
    if (!account) return json(res, 409, { error: 'YouTube belum terhubung.' });
    const accessToken = await accessTokenFor(account.refresh_token);

    const items = [];
    let pageToken;
    let title = '';
    do {
      const page = await youtubeApi(accessToken, 'playlistItems', {
        part: 'snippet,contentDetails',
        playlistId,
        maxResults: '50',
        ...(pageToken ? { pageToken } : {}),
      });
      title ||= page.items?.[0]?.snippet?.playlistTitle || '';
      for (const entry of page.items || []) {
        const mapped = mapItem(entry);
        if (mapped) items.push(mapped);
        if (items.length >= limit) break;
      }
      pageToken = page.nextPageToken;
    } while (pageToken && items.length < limit);

    return json(res, 200, { title: title || 'Playlist YouTube', items }, 'private, no-store');
  } catch (err) {
    console.error('yt-import-playlist error:', err?.message || err);
    return json(res, err.status || 502, { error: err.message || 'Gagal memuat playlist YouTube.' });
  }
}
