import { json, requireUser, dbSelect } from './_youtube.js';
import { limited } from './_limit.js';

// Admin window on the client error sink. The table is closed to the public, so
// the service key reads it here after the caller role is checked.
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  if (limited(req, res, 60)) return;
  try {
    const user = await requireUser(req);
    const rows = await dbSelect(`users?id=eq.${encodeURIComponent(user.id)}&select=role`);
    const role = Array.isArray(rows) ? rows[0]?.role : null;
    if (role !== 'admin' && role !== 'superadmin') return json(res, 403, { error: 'Khusus admin.' });
    const errors = await dbSelect(
      'client_errors?select=id,created_at,kind,message,route&order=created_at.desc&limit=50'
    );
    return json(res, 200, { errors });
  } catch (err) {
    if (err?.status === 401) return json(res, 401, { error: err.message });
    console.error('errors route:', err?.message || err);
    return json(res, 502, { error: 'Gagal memuat error.' });
  }
}
