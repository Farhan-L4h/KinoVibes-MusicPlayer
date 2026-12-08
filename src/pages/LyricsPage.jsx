import { memo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Mic2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Search,
  Loader2,
  Heart,
  ListPlus,
  Share2,
  Download,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Youtube,
  Maximize2,
  ListMusic,
} from 'lucide-react';
import { useMusicStore } from '../stores/music';
import { useFavoritesStore } from '../stores/favorites';
import { useTrackActions } from '../hooks/useTrackActions';
import { useArtColors } from '../hooks/useArtColors';
import { registerVideoSlot, unregisterVideoSlot } from '../player/videoSlot';
import { cn, formatTime } from '../lib/utils';
import { toast } from '../stores/toast';
import LyricsView from '../components/LyricsView';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import Slider from '../components/ui/Slider';
import SeekSlider from '../components/player/SeekSlider';
import CoverBackdrop from '../components/player/CoverBackdrop';
import TrackArt from '../components/TrackArt';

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

const TransportControls = memo(function TransportControls() {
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

const LyricsPage = () => {
  const track = useMusicStore((s) => s.currentTrack);
  const nowPlayingOpen = useMusicStore((s) => s.nowPlayingOpen);
  const playerMode = useMusicStore((s) => s.playerMode);
  const shuffle = useMusicStore((s) => s.shuffle);
  const repeat = useMusicStore((s) => s.repeat);
  const volume = useMusicStore((s) => s.volume);
  const muted = useMusicStore((s) => s.muted);
  const isFavorite = useFavoritesStore((s) => s.isFavorite);
  const actions = useTrackActions();
  const colors = useArtColors(track?.albumArt);
  const slotRef = useRef(null);

  const isYt = track?.source === 'youtube';
  const isUpload = track && !isYt && track.source !== 'spotify';

  useEffect(() => {
    if (!isYt || nowPlayingOpen) return undefined;
    if (playerMode === 'video') {
      const el = slotRef.current;
      if (el) registerVideoSlot(el, 2);
      return () => unregisterVideoSlot(el);
    }
    unregisterVideoSlot(slotRef.current);
    return undefined;
  }, [isYt, nowPlayingOpen, track?.id, playerMode]);

  if (!track) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-6 font-display text-2xl leading-relaxed sm:text-3xl">Lirik</h1>
        <EmptyState
          icon={Mic2}
          title="Belum ada lagu diputar"
          description="Cari dan putar lagu dulu. Lirik tersinkron akan tampil di sini otomatis."
          action={
            <Link to="/search">
              <Button size="sm">
                <Search size={15} /> Cari lagu
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const { setNowPlayingOpen, setPlayerMode, toggleShuffle, cycleRepeat, setVolume, toggleMute } = useMusicStore.getState();
  const fav = isFavorite(track);

  const share = async () => {
    const url =
      isYt && track.videoId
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

  return (
    <div
      data-lyrics="true"
      style={{ '--np-tint': colors?.a || '#6b6b66' }}
      className="kv-np relative flex h-[calc(100vh-11.5rem)] min-h-[540px] flex-col overflow-hidden rounded-kv-lg bg-black text-white shadow-kv-lg"
    >
      <CoverBackdrop url={track.albumArt} />

      <header className="relative z-10 flex shrink-0 items-center justify-between px-4 pt-3 sm:px-6 sm:pt-4">
        <span className="h-9 w-9" aria-hidden="true" />
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/60">
          {isYt ? 'YouTube Music' : track.source === 'spotify' ? 'Spotify' : 'Koleksi pribadi'}
        </p>
        <button
          type="button"
          onClick={() => setNowPlayingOpen(true, 'lyrics')}
          aria-label="Buka layar penuh"
          title="Layar penuh"
          className="kv-np-icon"
        >
          <Maximize2 size={16} />
        </button>
      </header>

      <div className="kv-np-stage relative z-10 flex min-h-0 flex-1 flex-col gap-5 px-4 pb-5 sm:flex-row sm:items-center sm:gap-10 sm:px-8 lg:gap-14 lg:px-12">
        {/* Left: Metrolist cover + metadata + controls */}
        <section className="kv-np-player order-2 flex w-full shrink-0 flex-col sm:order-1" aria-label="Kontrol pemutar">
          <div
            ref={slotRef}
            key={`art-${track.id}`}
            className="kv-np-art kv-fade relative mx-auto aspect-square w-full overflow-hidden rounded-[22px] bg-white/5 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.7)] max-sm:hidden"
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
                className="mt-0.5 block truncate text-sm text-white/70 underline-offset-2 hover:text-white hover:underline"
              >
                {track.artist || 'Unknown Artist'}
              </Link>
            </div>
            <div className="kv-pill shrink-0">
              <PillButton label="Bagikan" onClick={share}>
                <Share2 size={15} />
              </PillButton>
              <PillButton label={fav ? 'Hapus dari favorit' : 'Tambah ke favorit'} active={fav} onClick={() => actions.toggleLike(track)}>
                <Heart size={15} fill={fav ? 'currentColor' : 'none'} />
              </PillButton>
              <PillButton label="Tambah ke playlist" onClick={() => actions.openAddToPlaylist(track)}>
                <ListPlus size={15} />
              </PillButton>
              {isUpload && (
                <PillButton label="Unduh lagu" onClick={() => actions.download(track)}>
                  <Download size={15} />
                </PillButton>
              )}
            </div>
          </div>

          <SeekRow />
          <TransportControls />

          <div className="mt-4 flex items-center justify-between gap-2">
            <div className="kv-pill">
              <PillButton label="Antrean" onClick={() => setNowPlayingOpen(true, 'queue')}>
                <ListMusic size={16} />
              </PillButton>
              <PillButton label={shuffle ? 'Acak aktif' : 'Acak mati'} active={shuffle} onClick={toggleShuffle}>
                <Shuffle size={16} />
              </PillButton>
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
                <Slider
                  aria-label="Volume"
                  fill="#fff"
                  value={muted ? 0 : volume * 100}
                  max={100}
                  onChange={(e) => setVolume(Number(e.target.value) / 100)}
                />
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
            </div>
          </div>
        </section>

        {/* Right: Full-height immersive word-sync lyrics */}
        <section className="kv-np-lyrics order-1 flex min-h-0 min-w-0 flex-1 flex-col self-stretch sm:order-2" aria-label="Lirik">
          <LyricsView immersive />
        </section>
      </div>
    </div>
  );
};

export default LyricsPage;
