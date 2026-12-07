import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  ListPlus,
  Download,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Repeat,
  Repeat1,
  Loader2,
  Volume2,
  VolumeX,
  ListMusic,
  MicVocal,
  Youtube,
  Maximize,
  Minimize,
  X,
} from 'lucide-react';
import { cn, formatTime } from '../../lib/utils';
import TrackArt from '../TrackArt';
import { useMusicStore } from '../../stores/music';
import { useFavoritesStore } from '../../stores/favorites';
import { useTrackActions } from '../../hooks/useTrackActions';
import { useArtColors } from '../../hooks/useArtColors';
import { registerVideoSlot, unregisterVideoSlot } from '../../player/videoSlot';
import { toast } from '../../stores/toast';
import Slider from '../ui/Slider';
import LyricsView from '../LyricsView';
import QueueList from './QueueList';
import SeekSlider from './SeekSlider';
import CoverBackdrop from './CoverBackdrop';

const LYRICS_KEY = 'kv-np-lyrics';

const readLyricsPref = () => {
  try {
    const saved = localStorage.getItem(LYRICS_KEY);
    if (saved != null) return saved === '1';
  } catch { /* storage unavailable */ }
  return typeof window !== 'undefined' && window.innerWidth >= 640;
};

// Round icon button inside a tinted pill group (Metrolist desktop style).
const PillButton = ({ label, active = false, onClick, children, className }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    aria-pressed={active || undefined}
    onClick={onClick}
    className={cn('kv-pill-btn', active && 'is-on', className)}
  >
    {children}
  </button>
);

// Time-driven parts live in their own components so the 500 ms clock only
// re-renders the seek bar, not the cover, lyrics and queue.
const SeekRow = memo(function SeekRow() {
  const time = useMusicStore((s) => s.currentTime);
  const duration = useMusicStore((s) => s.duration);
  return (
    <div className="mt-4">
      <SeekSlider className="kv-np-seek" fill="#fff" />
      <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-white/70">
        <span>{formatTime(time)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
});

const Transport = memo(function Transport() {
  const playing = useMusicStore((s) => s.isPlaying);
  const status = useMusicStore((s) => s.status);
  const { togglePlay, nextTrack, previousTrack } = useMusicStore.getState();
  const loading = status === 'loading' || status === 'buffering';
  return (
    <div className="mt-3 flex items-center justify-center gap-2.5">
      <button type="button" onClick={previousTrack} aria-label="Lagu sebelumnya" title="Lagu sebelumnya" className="kv-np-skip">
        <SkipBack size={18} fill="currentColor" />
      </button>
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Jeda' : status === 'error' ? 'Coba putar lagi' : 'Putar'}
        className="kv-np-play"
      >
        {loading ? (
          <Loader2 size={20} className="animate-spin" />
        ) : playing ? (
          <Pause size={20} fill="currentColor" />
        ) : (
          <Play size={20} fill="currentColor" />
        )}
        <span>{loading ? 'Memuat' : playing ? 'Jeda' : 'Putar'}</span>
      </button>
      <button type="button" onClick={() => nextTrack(false)} aria-label="Lagu berikutnya" title="Lagu berikutnya" className="kv-np-skip">
        <SkipForward size={18} fill="currentColor" />
      </button>
    </div>
  );
});

export default function NowPlaying() {
  const open = useMusicStore((s) => s.nowPlayingOpen);
  const track = useMusicStore((s) => s.currentTrack);
  const tab = useMusicStore((s) => s.nowPlayingTab);
  const playerMode = useMusicStore((s) => s.playerMode);
  const shuffle = useMusicStore((s) => s.shuffle);
  const repeat = useMusicStore((s) => s.repeat);
  const volume = useMusicStore((s) => s.volume);
  const muted = useMusicStore((s) => s.muted);
  const status = useMusicStore((s) => s.status);
  const isFavorite = useFavoritesStore((s) => s.isFavorite);
  const actions = useTrackActions();
  const colors = useArtColors(track?.albumArt);
  const dialog = useRef(null);
  const slot = useRef(null);
  const touchStartY = useRef(null);
  const [showLyrics, setShowLyrics] = useState(readLyricsPref);
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);
  const queueOpen = tab === 'queue';
  const isYt = track?.source === 'youtube';
  const isUpload = track && !isYt && track.source !== 'spotify';
  const { setNowPlayingOpen, setNowPlayingTab, setPlayerMode, toggleShuffle, cycleRepeat, setVolume, toggleMute } =
    useMusicStore.getState();

  const toggleLyrics = useCallback(() => {
    setShowLyrics((prev) => {
      const next = !prev;
      try { localStorage.setItem(LYRICS_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const setQueueOpen = useCallback((next) => setNowPlayingTab(next ? 'queue' : 'lyrics'), [setNowPlayingTab]);

  // The app shell under this overlay is fully covered: tell it to stop
  // painting and stop background animations while the player is open.
  useEffect(() => {
    if (!open) return undefined;
    const root = document.documentElement;
    root.dataset.npOpen = '1';
    return () => { delete root.dataset.npOpen; };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    dialog.current?.focus();
    const onKey = (e) => {
      if (document.querySelector('[data-kv-modal]')) return;
      if (e.key === 'Escape') {
        const state = useMusicStore.getState();
        if (state.nowPlayingTab === 'queue') state.setNowPlayingTab('lyrics');
        else state.setNowPlayingOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const items = [...dialog.current.querySelectorAll('button:not(:disabled), input, a[href], [tabindex="0"]')].filter((el) => el.getClientRects().length);
      const first = items[0];
      const last = items.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last?.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, [open]);

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!open || !isYt) return undefined;
    if (playerMode === 'video') {
      const el = slot.current;
      registerVideoSlot(el, 3);
      return () => unregisterVideoSlot(el);
    }
    unregisterVideoSlot(slot.current);
    return undefined;
  }, [open, isYt, track?.id, playerMode, showLyrics]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => toast.error('Layar penuh tidak didukung di perangkat ini.'));
  };

  const share = async () => {
    if (!track) return;
    const url = isYt && track.videoId
      ? `https://music.youtube.com/watch?v=${track.videoId}`
      : track.spotifyId
        ? `https://open.spotify.com/track/${track.spotifyId}`
        : window.location.origin;
    const text = `${track.title} — ${track.artist || ''}`.trim();
    try {
      if (navigator.share) await navigator.share({ title: track.title, text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        toast.success('Tautan disalin');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') toast.error('Gagal membagikan lagu');
    }
  };

  const handleTouchStart = (e) => {
    const inLyrics = e.target.closest?.('[data-kv-np-scroll]');
    touchStartY.current = inLyrics ? null : e.touches[0].clientY;
  };
  const handleTouchMove = (e) => {
    if (touchStartY.current === null) return;
    if (e.touches[0].clientY - touchStartY.current > 90) {
      setNowPlayingOpen(false);
      touchStartY.current = null;
    }
  };

  if (!open || !track) return null;
  const fav = isFavorite(track);

  return (
    <div
      ref={dialog}
      data-kv-nowplaying
      data-lyrics={showLyrics || undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Sedang diputar"
      tabIndex={-1}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => { touchStartY.current = null; }}
      style={{ '--np-tint': colors?.a || '#6b6b66' }}
      className="kv-np kv-pop fixed inset-0 z-50 flex flex-col overflow-hidden bg-black text-white"
    >
      <CoverBackdrop url={track.albumArt} />

      <header className="relative z-10 flex shrink-0 items-center justify-between px-3 pt-3 sm:px-5 sm:pt-4">
        <button type="button" onClick={() => setNowPlayingOpen(false)} aria-label="Tutup tampilan sedang diputar" title="Tutup" className="kv-np-icon">
          <ChevronDown size={22} />
        </button>
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/60">
          {isYt ? 'YouTube Music' : track.source === 'spotify' ? 'Spotify' : 'Koleksi pribadi'}
        </p>
        <span className="h-10 w-10" aria-hidden="true" />
      </header>

      <main className="kv-np-stage relative z-10 flex min-h-0 flex-1 flex-col gap-4 px-4 pb-4 sm:flex-row sm:items-center sm:gap-10 sm:px-8 sm:pb-6 lg:gap-16 lg:px-14">
        {/* ---------------- player column ---------------- */}
        <section data-kv-np-left className="kv-np-player order-2 flex w-full shrink-0 flex-col sm:order-1" aria-label="Kontrol pemutar">
          <div
            ref={slot}
            key={`art-${track.id}`}
            className={cn(
              'kv-np-art kv-fade relative mx-auto aspect-square w-full overflow-hidden rounded-[22px] bg-white/5 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.7)]',
              showLyrics && 'max-sm:hidden'
            )}
          >
            {(!isYt || playerMode === 'music') && (
              <TrackArt
                src={track.albumArt}
                videoId={track.videoId}
                alt={`Sampul ${track.title}`}
                placeholderClassName="absolute inset-0 flex items-center justify-center text-white/50"
                placeholderSize={72}
              />
            )}
          </div>

          <div key={`meta-${track.id}`} className="kv-fade mt-5 flex min-w-0 items-start gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="kv-np-title truncate">{track.title}</h1>
              <Link
                to={`/artist/${encodeURIComponent(track.artist || 'Unknown Artist')}`}
                onClick={() => setNowPlayingOpen(false)}
                className="mt-0.5 block truncate text-sm text-white/70 underline-offset-2 hover:text-white hover:underline"
              >
                {track.artist || 'Unknown Artist'}
              </Link>
            </div>
            <div className="kv-pill shrink-0">
              <PillButton label="Bagikan" onClick={share}><Share2 size={15} /></PillButton>
              <PillButton label={fav ? 'Hapus dari favorit' : 'Tambah ke favorit'} active={fav} onClick={() => actions.toggleLike(track)}>
                <Heart size={15} fill={fav ? 'currentColor' : 'none'} />
              </PillButton>
              <PillButton label="Tambah ke playlist" onClick={() => actions.openAddToPlaylist(track)}><ListPlus size={15} /></PillButton>
              {isUpload && (
                <PillButton label="Unduh lagu" onClick={() => actions.download(track)}><Download size={15} /></PillButton>
              )}
            </div>
          </div>

          <SeekRow />
          <Transport />

          <div className="mt-5 flex items-center justify-between gap-2">
            <div className="kv-pill">
              <PillButton label="Antrean" active={queueOpen} onClick={() => setQueueOpen(!queueOpen)}><ListMusic size={16} /></PillButton>
              <PillButton label={showLyrics ? 'Sembunyikan lirik' : 'Tampilkan lirik'} active={showLyrics} onClick={toggleLyrics}><MicVocal size={16} /></PillButton>
              <PillButton label={shuffle ? 'Acak aktif' : 'Acak mati'} active={shuffle} onClick={toggleShuffle}><Shuffle size={16} /></PillButton>
              <PillButton
                label={repeat === 'one' ? 'Ulang satu lagu' : repeat === 'all' ? 'Ulang semua' : 'Ulang mati'}
                active={repeat !== 'off'}
                onClick={cycleRepeat}
              >
                {repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
              </PillButton>
            </div>
            <div className="kv-pill">
              <PillButton label={muted ? 'Bunyikan' : 'Bisukan'} onClick={toggleMute}>
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </PillButton>
              <span className="hidden w-20 items-center px-1 lg:flex">
                <Slider aria-label="Volume" fill="#fff" value={muted ? 0 : volume * 100} max={100} onChange={(e) => setVolume(Number(e.target.value) / 100)} />
              </span>
              {isYt && (
                <PillButton
                  label={playerMode === 'video' ? 'Mode lagu' : 'Mode video'}
                  active={playerMode === 'video'}
                  onClick={() => setPlayerMode(playerMode === 'video' ? 'music' : 'video')}
                >
                  <Youtube size={16} />
                </PillButton>
              )}
              <PillButton label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'} onClick={toggleFullscreen} className="max-sm:hidden">
                {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
              </PillButton>
            </div>
          </div>

          {(status === 'buffering' || status === 'error') && (
            <p role="status" className="mt-3 text-center text-xs text-white/60">
              {status === 'error' ? 'Pemutaran terhenti. Tekan putar untuk mencoba lagi.' : 'Menunggu audio. Pemutaran lanjut setelah buffer siap.'}
            </p>
          )}
        </section>

        {/* ---------------- lyrics column ---------------- */}
        {showLyrics && (
          <section data-kv-np-scroll className="kv-np-lyrics order-1 flex min-h-0 min-w-0 flex-1 flex-col self-stretch sm:order-2" aria-label="Lirik">
            <LyricsView immersive />
          </section>
        )}
      </main>

      {/* ---------------- queue drawer ---------------- */}
      {queueOpen && (
        <>
          <button
            type="button"
            aria-label="Tutup antrean"
            className="absolute inset-0 z-20 cursor-default bg-black/30 sm:bg-transparent"
            onClick={() => setQueueOpen(false)}
          />
          <aside data-kv-np-scroll className="kv-np-queue kv-pop absolute inset-x-2 bottom-2 top-16 z-30 flex flex-col overflow-hidden rounded-[22px] sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-4 sm:w-[380px]" aria-label="Antrean">
            <div className="flex shrink-0 items-center justify-between px-4 pb-2 pt-4">
              <h2 className="text-lg font-bold tracking-tight">Antrean</h2>
              <button type="button" onClick={() => setQueueOpen(false)} aria-label="Tutup antrean" className="kv-np-icon">
                <X size={18} />
              </button>
            </div>
            <div className="kv-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-4">
              <QueueList />
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
