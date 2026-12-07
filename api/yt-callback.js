import {
  json,
  isConfigured,
  readState,
  exchangeCode,
  dbUpsertAccount,
  youtubeApi,
  origin,
} from './_youtube.js';

const backToProfile = (req, res, params) => {
  const url = new URL('/profile', origin(req));
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  res.statusCode = 302;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', url.toString());
  res.end();
};

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!isConfigured()) return backToProfile(req, res, { youtube: 'config' });

  const url = new URL(req.url, 'http://localhost');
  const code = url.searchParams.get('code');
  const state = readState(url.searchParams.get('state'));
  if (url.searchParams.get('error')) return backToProfile(req, res, { youtube: 'denied' });
  if (!code || !state) return backToProfile(req, res, { youtube: 'invalid' });

  try {
    const tokens = await exchangeCode(req, code);
    if (!tokens.refresh_token) {
      // Google only returns a refresh token on the first consent; prompt=consent
      // asks for it again, so this means the grant was reused unexpectedly.
      return backToProfile(req, res, { youtube: 'no_refresh' });
    }

    let channelTitle = '';
    let channelId = '';
    try {
      const channels = await youtubeApi(tokens.access_token, 'channels', { part: 'snippet', mine: 'true' });
      channelTitle = channels?.items?.[0]?.snippet?.title || '';
      channelId = channels?.items?.[0]?.id || '';
    } catch {
      /* channel info is cosmetic; the token is still valid */
    }

    await dbUpsertAccount({
      user_id: state.uid,
      refresh_token: tokens.refresh_token,
      channel_title: channelTitle || null,
      channel_id: channelId || null,
      scope: tokens.scope || null,
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    return backToProfile(req, res, { youtube: 'connected' });
  } catch (err) {
    console.error('yt-callback error:', err?.message || err);
    return backToProfile(req, res, { youtube: 'failed' });
  }
}
