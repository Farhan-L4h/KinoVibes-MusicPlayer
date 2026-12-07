import { json, isConfigured, requireUser, dbDeleteAccount } from './_youtube.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!isConfigured()) return json(res, 503, { error: 'Integrasi YouTube belum disiapkan di server.' });
  try {
    const user = await requireUser(req);
    await dbDeleteAccount(user.id);
    return json(res, 200, { connected: false });
  } catch (err) {
    return json(res, err.status || 500, { error: err.message || 'Gagal memutuskan YouTube.' });
  }
}
