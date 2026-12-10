// Approving an account must also confirm its email, or Supabase refuses the
// login with `email_not_confirmed`. The profile RPC only flips users.status,
// so this route confirms the email with the service key first, then runs the
// same RPC as the caller (its admin/self/target guards still apply).
const URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const ANON = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const serviceHeaders = () => ({
  apikey: SERVICE,
  Authorization: `Bearer ${SERVICE}`,
  'Content-Type': 'application/json',
});

const json = (res, code, body) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

const caller = async (req) => {
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '')?.[1]?.trim();
  if (!token) return null;
  const res = await fetch(`${URL}/auth/v1/user`, {
    headers: { apikey: ANON, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const user = await res.json();
  return user?.id ? { user, token } : null;
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });
  if (!URL || !ANON || !SERVICE) return json(res, 500, { error: 'Konfirmasi email belum diatur di server.' });
  const target = String(req.query?.target || '');
  if (!target) return json(res, 400, { error: 'Akun tidak ditemukan.' });

  const who = await caller(req);
  if (!who) return json(res, 401, { error: 'Sesi tidak valid. Masuk ulang lalu coba lagi.' });

  const rows = await fetch(`${URL}/rest/v1/users?id=eq.${who.user.id}&select=role`, { headers: serviceHeaders() })
    .then((r) => r.json())
    .catch(() => []);
  if (!['admin', 'superadmin'].includes(rows?.[0]?.role)) return json(res, 403, { error: 'Akses ditolak.' });

  // Confirm first: if this fails the account stays pending (admin can retry),
  // never approved-but-unable-to-log-in.
  const confirmed = await fetch(`${URL}/auth/v1/admin/users/${encodeURIComponent(target)}`, {
    method: 'PUT',
    headers: serviceHeaders(),
    body: JSON.stringify({ email_confirm: true }),
  });
  if (!confirmed.ok) return json(res, 502, { error: 'Gagal mengonfirmasi email akun.' });

  const set = await fetch(`${URL}/rest/v1/rpc/kv_admin_set_status`, {
    method: 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ target, new_status: 'approved' }),
  });
  if (!set.ok) {
    const body = await set.json().catch(() => ({}));
    return json(res, 400, { error: body.message || 'Gagal menyetujui akun.' });
  }
  return json(res, 200, { ok: true });
}
