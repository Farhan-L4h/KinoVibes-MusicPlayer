import { json, isConfigured, missingConfig, requireUser, loadAccount } from './_youtube.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (!isConfigured()) {
    return json(res, 200, { configured: false, connected: false, missing: missingConfig() });
  }
  try {
    const user = await requireUser(req);
    const account = await loadAccount(user.id);
    return json(res, 200, {
      configured: true,
      connected: Boolean(account),
      channelTitle: account?.channel_title || '',
      connectedAt: account?.connected_at || null,
    });
  } catch (err) {
    return json(res, err.status || 500, { error: err.message || 'Gagal memeriksa koneksi YouTube.' });
  }
}
