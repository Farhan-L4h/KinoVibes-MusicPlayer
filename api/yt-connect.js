import { json, isConfigured, missingConfig, requireUser, createState, authUrl } from './_youtube.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!isConfigured()) {
    return json(res, 503, {
      error: 'Integrasi YouTube belum disiapkan di server.',
      missing: missingConfig(),
    });
  }
  try {
    const user = await requireUser(req);
    return json(res, 200, { authUrl: authUrl(req, createState(user.id)) });
  } catch (err) {
    return json(res, err.status || 500, { error: err.message || 'Gagal memulai koneksi YouTube.' });
  }
}
