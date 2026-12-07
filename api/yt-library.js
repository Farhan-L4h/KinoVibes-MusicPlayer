import { json, isConfigured, requireUser, loadAccount, accessTokenFor, youtubeApi } from './_youtube.js';

// Lists the user's own playlists and liked-music count through the official
// Data API. Nothing is stored: the library is read on demand so Postgres only
// holds the single refresh-token row.
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!isConfigured()) return json(res, 503, { error: 'Integrasi YouTube belum disiapkan di server.' });

  try {
    const user = await requireUser(req);
    const account = await loadAccount(user.id);
    if (!account) return json(res, 409, { error: 'YouTube belum terhubung.' });
    const accessToken = await accessTokenFor(account.refresh_token);

    const playlists = [];
    let pageToken;
    do {
      const page = await youtubeApi(accessToken, 'playlists', {
        part: 'snippet,contentDetails',
        mine: 'true',
        maxResults: '25',
        ...(pageToken ? { pageToken } : {}),
      });
      for (const item of page.items || []) {
        playlists.push({
          id: item.id,
          title: item.snippet?.title || 'Playlist',
          count: item.contentDetails?.itemCount || 0,
          thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || null,
        });
      }
      pageToken = page.nextPageToken;
    } while (pageToken && playlists.length < 50);

    let likedCount = 0;
    try {
      const liked = await youtubeApi(accessToken, 'playlistItems', {
        part: 'id',
        playlistId: 'LL',
        maxResults: '1',
      });
      likedCount = liked.pageInfo?.totalResults ?? 0;
    } catch {
      /* liked list unavailable (empty account or scope issue) */
    }

    return json(res, 200, {
      channelTitle: account.channel_title || '',
      playlists,
      likedCount,
    }, 'private, no-store');
  } catch (err) {
    console.error('yt-library error:', err?.message || err);
    return json(res, err.status || 502, { error: err.message || 'Gagal memuat library YouTube.' });
  }
}
