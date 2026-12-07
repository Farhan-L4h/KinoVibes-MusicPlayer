import { useCallback, useEffect, useState } from 'react';
import { Link2, Unlink, Loader2, CheckCircle2, Youtube, Play, RefreshCw, Heart, ListMusic } from 'lucide-react';
import { useMusicStore } from '../stores/music';
import { ytItemToTrack } from '../services/ytApi';
import { getYouTubeStatus, beginYouTubeConnect, disconnectYouTube, fetchYouTubeLibrary, fetchYouTubePlaylist } from '../services/youtubeApi';
import Button from './ui/Button';
import Badge from './ui/Badge';
import { toast } from '../stores/toast';

const STATUS_MESSAGES = {
  connected: ['success', 'YouTube terhubung.'],
  denied: ['error', 'Izin YouTube dibatalkan.'],
  invalid: ['error', 'Permintaan YouTube tidak valid. Coba hubungkan lagi.'],
  no_refresh: ['error', 'Google tidak memberi akses offline. Coba hubungkan ulang.'],
  failed: ['error', 'Gagal menghubungkan YouTube.'],
  config: ['error', 'Integrasi YouTube belum disiapkan di server.'],
};

const YouTubeCard = () => {
  const [status, setStatus] = useState({ configured: true, connected: false, channelTitle: '' });
  const [loading, setLoading] = useState(true);
  const [library, setLibrary] = useState(null);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    try {
      const next = await getYouTubeStatus();
      setStatus(next);
      setError('');
    } catch (err) {
      if (err.status === 401) return;
      setError(err.message || 'Status YouTube tidak tersedia.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    try {
      const next = await fetchYouTubeLibrary();
      setLibrary(next);
      setError('');
    } catch (err) {
      setLibrary(null);
      setError(err.message || 'Gagal memuat library YouTube.');
    } finally {
      setLoadingLibrary(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('youtube');
    if (result && STATUS_MESSAGES[result]) {
      const [kind, message] = STATUS_MESSAGES[result];
      toast[kind](message);
      params.delete('youtube');
      const query = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
    }
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (status.connected) loadLibrary();
  }, [status.connected, loadLibrary]);

  const handleConnect = async () => {
    setBusy('connect');
    try {
      await beginYouTubeConnect();
    } catch (err) {
      const suffix = Array.isArray(err.missing) && err.missing.length ? ` (kurang: ${err.missing.join(', ')})` : '';
      toast.error(`${err.message}${suffix}`);
      setBusy('');
    }
  };

  const handleDisconnect = async () => {
    setBusy('disconnect');
    try {
      await disconnectYouTube();
      setStatus((prev) => ({ ...prev, connected: false, channelTitle: '' }));
      setLibrary(null);
      toast.info('YouTube diputuskan.');
    } catch (err) {
      toast.error(err.message || 'Gagal memutuskan YouTube.');
    } finally {
      setBusy('');
    }
  };

  const playPlaylist = async (playlist) => {
    setBusy(playlist.id);
    try {
      const data = await fetchYouTubePlaylist(playlist.id);
      const tracks = (data.items || []).map(ytItemToTrack).filter((t) => t.videoId);
      if (!tracks.length) {
        toast.info('Playlist ini kosong.');
        return;
      }
      useMusicStore.getState().playTrack(tracks[0], tracks);
      toast.success(`Memutar ${tracks.length} lagu dari ${data.title || playlist.title}.`);
    } catch (err) {
      toast.error(err.message || 'Gagal memutar playlist YouTube.');
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="kv-card p-4 sm:p-5" aria-label="Integrasi YouTube">
      <h2 className="mb-3 flex items-center gap-2 font-display text-sm leading-relaxed">
        <Youtube size={18} /> YouTube Music
      </h2>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-kv-ink-muted">
          <Loader2 size={15} className="animate-spin" /> Memeriksa koneksi…
        </p>
      ) : !status.configured ? (
        <div className="space-y-2 text-sm leading-relaxed text-kv-ink-muted">
          <p>Integrasi YouTube butuh setup sekali dari pemilik aplikasi:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Buat OAuth client (Web application) di Google Cloud Console.</li>
            <li>
              Tambahkan Authorized redirect URI: <span className="break-all font-mono text-xs">{`${window.location.origin}/api/yt-callback`}</span>
            </li>
            <li>
              Set env server <span className="font-mono text-xs">GOOGLE_CLIENT_ID</span>,{' '}
              <span className="font-mono text-xs">GOOGLE_CLIENT_SECRET</span>,{' '}
              <span className="font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</span>.
            </li>
            <li>Jalankan migrasi <span className="font-mono text-xs">003_youtube_accounts.sql</span> lalu deploy ulang.</li>
          </ol>
          <p className="text-xs">Hanya refresh token yang disimpan (1 baris per akun). Library dibaca langsung dari YouTube, tidak disalin ke database.</p>
        </div>
      ) : !status.connected ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-kv-ink-muted">
            Hubungkan akun YouTube supaya playlist dan lagu yang kamu sukai bisa diputar langsung di KinoVibe tanpa menyalin apa pun ke database.
          </p>
          <ul className="space-y-1 text-xs text-kv-ink-muted">
            <li>• Playlist kamu dan playlist yang kamu ikuti.</li>
            <li>• Lagu yang kamu sukai (liked music).</li>
            <li>• Hanya akses baca (youtube.readonly) — KinoVibe tidak bisa mengubah akunmu.</li>
          </ul>
          <Button size="sm" onClick={handleConnect} disabled={busy === 'connect'}>
            {busy === 'connect' ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
            Hubungkan YouTube
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 size={16} className="text-kv-success" aria-hidden="true" />
            <span className="text-sm font-semibold">{status.channelTitle || 'Terhubung'}</span>
            <Badge tone="success">Terhubung</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-kv-ink-muted">
            {library && (
              <span className="flex items-center gap-1.5">
                <Heart size={13} /> {library.likedCount} lagu disukai
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1.5">
              <ListMusic size={13} /> {library?.playlists?.length ?? 0} playlist
            </span>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={loadLibrary} disabled={loadingLibrary}>
              {loadingLibrary ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Muat ulang
            </Button>
          </div>

          {error && <p role="alert" className="text-xs text-kv-danger">{error}</p>}

          {loadingLibrary && !library && (
            <p className="flex items-center gap-2 text-sm text-kv-ink-muted">
              <Loader2 size={15} className="animate-spin" /> Memuat playlist…
            </p>
          )}

          {library?.playlists?.length > 0 && (
            <ul className="divide-y divide-kv-line">
              {library.playlists.map((playlist) => (
                <li key={playlist.id} className="flex items-center gap-3 py-2">
                  <span className="block h-10 w-10 shrink-0 overflow-hidden rounded-md border border-kv-line bg-kv-muted">
                    {playlist.thumbnail ? (
                      <img src={playlist.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center"><ListMusic size={16} /></span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{playlist.title}</span>
                    <span className="font-mono text-[11px] text-kv-ink-muted">{playlist.count} lagu</span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => playPlaylist(playlist)} disabled={busy === playlist.id}>
                    {busy === playlist.id ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} fill="currentColor" />}
                    Putar
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <Button size="sm" variant="ghost" onClick={handleDisconnect} disabled={busy === 'disconnect'}>
            <Unlink size={15} /> Putuskan
          </Button>
        </div>
      )}
    </section>
  );
};

export default YouTubeCard;
