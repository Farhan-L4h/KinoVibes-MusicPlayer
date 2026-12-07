import crypto from 'node:crypto';

// Shared server helpers for the YouTube integration. Nothing here may be
// imported by the browser bundle: it reads server-only env vars.

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const STATIC_REDIRECT = process.env.GOOGLE_REDIRECT_URI || '';

export const YOUTUBE_SCOPES = ['https://www.googleapis.com/auth/youtube.readonly'];

export const isConfigured = () =>
  Boolean(SUPABASE_URL && SUPABASE_ANON && SERVICE_KEY && CLIENT_ID && CLIENT_SECRET);

export const missingConfig = () => {
  const missing = [];
  if (!SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!SUPABASE_ANON) missing.push('SUPABASE_ANON_KEY');
  if (!SERVICE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!CLIENT_ID) missing.push('GOOGLE_CLIENT_ID');
  if (!CLIENT_SECRET) missing.push('GOOGLE_CLIENT_SECRET');
  return missing;
};

export const origin = (req) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173').split(',')[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
  const proto = String(req.headers['x-forwarded-proto'] || (local ? 'http' : 'https')).split(',')[0].trim();
  return `${proto}://${host}`;
};

export const redirectUri = (req) => STATIC_REDIRECT || `${origin(req)}/api/yt-callback`;

export const json = (res, code, body, cache = 'no-store') => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.end(JSON.stringify(body));
};

export const bearer = (req) => {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : '';
};

export const requireUser = async (req) => {
  const token = bearer(req);
  if (!token) {
    const err = new Error('Butuh login.');
    err.status = 401;
    throw err;
  }
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = new Error('Sesi tidak valid. Masuk ulang lalu coba lagi.');
    err.status = 401;
    throw err;
  }
  const user = await res.json();
  if (!user?.id) {
    const err = new Error('Sesi tidak valid.');
    err.status = 401;
    throw err;
  }
  return user;
};

const serviceHeaders = () => ({
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
});

export const dbSelect = async (query) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, { headers: serviceHeaders() });
  if (!res.ok) throw new Error(`Supabase select gagal (${res.status})`);
  return res.json();
};

export const dbUpsertAccount = async (row) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/youtube_accounts`, {
    method: 'POST',
    headers: { ...serviceHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row),
  });
  if (!res.ok) throw new Error(`Supabase upsert gagal (${res.status})`);
};

export const dbDeleteAccount = async (userId) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/youtube_accounts?user_id=eq.${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: serviceHeaders(),
  });
  if (!res.ok) throw new Error(`Supabase delete gagal (${res.status})`);
};

const sign = (value) => crypto.createHmac('sha256', CLIENT_SECRET).update(value).digest('base64url');

// OAuth state is stateless: user id + timestamp, signed with the client secret.
export const createState = (userId) => {
  const payload = Buffer.from(JSON.stringify({ uid: userId, ts: Date.now() }), 'utf8').toString('base64url');
  return `${payload}.${sign(payload)}`;
};

export const readState = (state) => {
  const [payload, signature] = String(state || '').split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.uid || !data?.ts) return null;
    // 15 minutes is plenty for a consent screen.
    if (Date.now() - data.ts > 15 * 60_000) return null;
    return data;
  } catch {
    return null;
  }
};

export const authUrl = (req, state) => {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(req),
    response_type: 'code',
    scope: YOUTUBE_SCOPES.join(' '),
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
};

export const exchangeCode = async (req, code) => {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      redirect_uri: redirectUri(req),
      grant_type: 'authorization_code',
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error_description || body.error || 'Gagal menukar kode OAuth.');
  return body;
};

export const accessTokenFor = async (refreshToken) => {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const body = await res.json();
  if (!res.ok) {
    const err = new Error(body.error === 'invalid_grant' ? 'Koneksi YouTube sudah tidak berlaku. Hubungkan ulang.' : 'Gagal memperbarui akses YouTube.');
    err.status = body.error === 'invalid_grant' ? 409 : 502;
    throw err;
  }
  return body.access_token;
};

export const youtubeApi = async (accessToken, path, params) => {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [key, value] of Object.entries(params || {})) url.searchParams.set(key, String(value));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const body = await res.json();
  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason || body?.error?.message || `YouTube API ${res.status}`;
    const err = new Error(reason);
    err.status = res.status;
    throw err;
  }
  return body;
};

export const loadAccount = async (userId) => {
  const rows = await dbSelect(`youtube_accounts?user_id=eq.${encodeURIComponent(userId)}&select=refresh_token,channel_title,channel_id,connected_at`);
  return Array.isArray(rows) ? rows[0] || null : null;
};
