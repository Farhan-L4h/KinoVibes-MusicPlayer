import { supabase } from '../config/supabase';

const rpc = async (fn, args) => {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message || 'Aksi admin gagal.');
};

export const listUsers = async () => {
  const { data, error } = await supabase.rpc('kv_admin_list_users');
  if (error) throw new Error(error.message || 'Gagal memuat daftar akun.');
  return data || [];
};

// Approving goes through the server route because it must confirm the email
// too; rejecting only touches the profile row.
export const setUserStatus = async (id, status) => {
  if (status !== 'approved') return rpc('kv_admin_set_status', { target: id, new_status: status });
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Sesi berakhir. Masuk ulang lalu coba lagi.');
  const res = await fetch(`/api/admin-approve?target=${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Gagal menyetujui akun.');
};
// Client errors collected by /api/log; the route checks the admin role again.
export const fetchClientErrors = async () => {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Sesi berakhir. Masuk ulang lalu coba lagi.');
  const res = await fetch('/api/errors', { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Gagal memuat error.');
  return body.errors || [];
};

export const setUserBanned = (id, banned) => rpc('kv_admin_set_banned', { target: id, banned });
export const setUserLimited = (id, limited) => rpc('kv_admin_set_limited', { target: id, limited });
export const setUserRole = (id, role) => rpc('kv_admin_set_role', { target: id, new_role: role });
export const deleteUser = (id) => rpc('kv_admin_delete_user', { target: id });