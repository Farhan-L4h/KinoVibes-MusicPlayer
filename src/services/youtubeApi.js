import { supabase } from '../config/supabase';

// Client side of the YouTube integration. The OAuth token never reaches this
// file: it stays in Supabase and is used only by the /api routes.

const authHeader = async () => {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Sesi berakhir. Masuk ulang lalu coba lagi.');
  return { Authorization: `Bearer ${token}` };
};

const request = async (path, options = {}) => {
  const headers = { ...(await authHeader()), ...(options.headers || {}) };
  const res = await fetch(path, { ...options, headers });
  let body = {};
  try {
    body = await res.json();
  } catch {
    body = {};
  }
  if (!res.ok) {
    const error = new Error(body.error || `Permintaan gagal (${res.status}).`);
    error.status = res.status;
    error.missing = body.missing;
    throw error;
  }
  return body;
};

export const getYouTubeStatus = () => request('/api/yt-status');

export const beginYouTubeConnect = async () => {
  const { authUrl } = await request('/api/yt-connect');
  if (!authUrl) throw new Error('URL login YouTube tidak tersedia.');
  window.location.assign(authUrl);
};

export const disconnectYouTube = () => request('/api/yt-disconnect', { method: 'POST' });

export const fetchYouTubeLibrary = () => request('/api/yt-library');

export const fetchYouTubePlaylist = (id, limit = 100) =>
  request(`/api/yt-import-playlist?id=${encodeURIComponent(id)}&limit=${limit}`);
