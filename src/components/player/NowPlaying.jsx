import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  ListPlus,
  Download,
  Tv,
  Music,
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
} from 'lucide-react';
import { cn } from '../../lib/utils';
import TrackArt from '../TrackArt';
import { useMusicStore } from '../../stores/music';
import { useFavoritesStore } from '../../stores/favorites';
import { useTrackActions } from '../../hooks/useTrackActions';
import { registerVideoSlot, unregisterVideoSlot } from '../../player/videoSlot';
import Ambient from '../Ambient';
import Tabs from '../ui/Tabs';
import Slider from '../ui/Slider';
import LyricsView from '../LyricsView';
import QueueList from './QueueList';
import SeekSlider from './SeekSlider';
import { formatTime } from '../../lib/utils';

const ControlButton = ({ label, active = false, onClick, children, className }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    aria-pressed={active || undefined}
    onClick={onClick}
    className={cn(
      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-kv-ink-muted transition-colors hover:bg-kv-ink/8 hover:text-kv-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-kv-ink',
      active && 'bg-kv-ink/10 text-kv-ink',
      className
    )}
  >
    {children}
  </button>
);

export default function NowPlaying() {
  const open = useMusicStore((s) => s.nowPlayingOpen);
  const track = useMusicStore((s) => s.currentTrack);
  const tab = useMusicStore((s) => s.nowPlayingTab);
  const playerMode = useMusicStore((s) => s.playerMode);
  const setPlayerMode = useMusicStore((s) => s.setPlayerMode);
  const playing = useMusicStore((s) => s.isPlaying);
  const status = useMusicStore((s) => s.status);
  const time = useMusicStore((s) => s.currentTime);
  const duration = useMusicStore((s) => s.duration);
  const shuffle = useMusicStore((s) => s.shuffle);
  const repeat = useMusicStore((s) => s.repeat);
  const volume = useMusicStore((s) => s.volume);
  const muted = useMusicStore((s) => s.muted);
  const isFavorite = useFavoritesStore((s) => s.isFavorite);
  const actions = useTrackActions();
  const dialog = useRef(null);
  const slot = useRef(null);
  const touchStartY = useRef(null);
  const isYt = track?.source === 'youtube';
  const loading = status === 'loading' || status === 'buffering';
  const { setNowPlayingOpen, setNowPlayingTab, togglePlay, nextTrack, previousTrack, toggleShuffle, cycleRepeat, setVolume, toggleMute } =
    useMusicStore.getState();

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    dialog.current?.focus();
    const onKey = (e) => {
      if (document.querySelector('[data-kv-modal]')) return;
      if (e.key === 'Escape') useMusicStore.getState().setNowPlayingOpen(false);
      if (e.key !== 'Tab') return;
      const items = [...dialog.current.querySelectorAll('button:not(:disabled), input, [tabindex="0"]')].filter((el) => el.getClientRects().length);
      const first = items[0];
      const last = items.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last?.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus?.(); };
  }, [open]);

  useEffect(() => {
    if (!open || !isYt) return undefined;
    if (playerMode === 'video') {
      const el = slot.current;
      registerVideoSlot(el, 3);
      return () => unregisterVideoSlot(el);
    }
    unregisterVideoSlot(slot.current);
    return undefined;
  }, [open, isYt, track?.id, playerMode]);

  const handleTouchStart = (e) => {
    touchStartY.current = !dialog.current || dialog.current.scrollTop <= 15 ? e.touches[0].clientY : null;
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
  const progress = duration > 0 ? Math.min(1, time / duration) : 0;

  return (
    <div
      ref={dialog}
      data-kv-nowplaying
      role="dialog"
      aria-modal="true"
      aria-label="Sedang diputar"
      tabIndex={-1}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => { touchStartY.current = null; }}
      className="kv-np kv-pop fixed inset-0 z-50 flex flex-col overflow-y-auto bg-kv-panel text-kv-ink sm:overflow-hidden"
    >
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <Ambient url={track.albumArt} opacity={0.85} />
        <div className="kv-np-veil absolute inset-0" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1180px] flex-1 flex-col px-4 pb-5 pt-3 sm:px-6 sm:pb-6 sm:pt-4 lg:px-8 lg:pb-7 lg:pt-5">
        <div aria-hidden="true" className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-kv-ink/25 sm:hidden" />

        <header className="mb-3 flex shrink-0 items-center justify-between gap-2 sm:mb-5 lg:mb-6">
          <ControlButton label="Tutup tampilan sedang diputar" onClick={() => setNowPlayingOpen(false)}>
            <ChevronDown size={22} />
          </ControlButton>

          {isYt ? (
            <div className="kv-np-switch flex items-center rounded-full p-0.5" role="group" aria-label="Mode pemutaran">
              <button
                type="button"
                onClick={() => setPlayerMode('music')}
                aria-pressed={playerMode === 'music'}
                className={cn('kv-np-switch-btn', playerMode === 'music' && 'is-on')}
              >
                <Music size={12} aria-hidden="true" /> Lagu
              </button>
              <button
                type="button"
                onClick={() => setPlayerMode('video')}
                aria-pressed={playerMode === 'video'}
                className={cn('kv-np-switch-btn', playerMode === 'video' && 'is-on')}
              >
                <Tv size={12} aria-hidden="true" /> Video
              </button>
            </div>
          ) : (
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-kv-ink-muted">
              {track.source === 'spotify' ? 'Spotify' : 'Koleksi pribadi'}
            </p>
          )}

          <div className="flex items-center gap-1">
            <ControlButton label="Tambah ke playlist" onClick={() => actions.openAddToPlaylist(track)}>
              <ListPlus size={19} />
            </ControlButton>
            <ControlButton
              label={fav ? 'Hapus dari favorit' : 'Tambah ke favorit'}
              onClick={() => actions.toggleLike(track)}
              active={fav}
            >
              <Heart size={19} fill={fav ? 'currentColor' : 'none'} />
            </ControlButton>
          </div>
        </header>

        {/* Two columns from 640px up: a half-screen window keeps the cover on the
            left and the lyrics on the right instead of stacking them. */}
        <div className="grid min-w-0 gap-5 sm:min-h-0 sm:flex-1 sm:grid-cols-[minmax(0,clamp(180px,26vw,320px))_minmax(0,1fr)] sm:gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-12">
          {/* ---------------- left: art + transport ---------------- */}
          <div className="kv-scroll flex min-w-0 shrink-0 flex-col sm:h-full sm:min-h-0 sm:overflow-y-auto sm:pr-1">
            <div className="mx-auto w-full shrink-0 max-w-[300px] sm:mx-0 sm:max-w-[min(100%,38vh)]">
              <div
                ref={slot}
                key={`art-${track.id}`}
                className="kv-fade relative aspect-square w-full overflow-hidden rounded-[22px] bg-kv-muted shadow-kv-lg ring-1 ring-kv-line/40"
              >
                {(!isYt || playerMode === 'music') && (
                  <TrackArt
                    src={track.albumArt}
                    videoId={track.videoId}
                    alt={`Sampul ${track.title}`}
                    placeholderClassName="absolute inset-0 flex items-center justify-center text-kv-ink-muted"
                    placeholderSize={72}
                  />
                )}
              </div>
            </div>

            <div key={`meta-${track.id}`} className="kv-fade mt-4 min-w-0 shrink-0 lg:mt-5">
              <h1 className="kv-np-title break-words">{track.title}</h1>
              <div className="mt-1.5 flex min-w-0 items-baseline gap-2">
                <Link
                  to={`/artist/${encodeURIComponent(track.artist || 'Unknown Artist')}`}
                  onClick={() => setNowPlayingOpen(false)}
                  className="min-w-0 truncate text-sm font-semibold text-kv-ink-muted underline-offset-2 hover:text-kv-ink hover:underline sm:text-base"
                >
                  {track.artist || 'Unknown Artist'}
                </Link>
              </div>
              {track.album && (
                <p className="mt-1 truncate font-mono text-[10px] uppercase tracking-[0.22em] text-kv-ink-muted/70">{track.album}</p>
              )}
            </div>

            <div className="mt-4 shrink-0 lg:mt-5">
              <div className="flex items-center gap-3">
                <span className="w-10 shrink-0 font-mono text-[11px] tabular-nums text-kv-ink-muted">{formatTime(time)}</span>
                <SeekSlider className="min-w-0 flex-1" />
                <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-kv-ink-muted">{formatTime(duration)}</span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-1 sm:justify-center sm:gap-3">
                <ControlButton label={shuffle ? 'Acak aktif' : 'Acak mati'} active={shuffle} onClick={toggleShuffle} className="hidden lg:flex">
                  <Shuffle size={18} />
                </ControlButton>
                <ControlButton label="Lagu sebelumnya" onClick={previousTrack}>
                  <SkipBack size={22} fill="currentColor" />
                </ControlButton>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'Jeda' : status === 'error' ? 'Coba putar lagi' : 'Putar'}
                  className="kv-np-play flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-kv-ink text-kv-panel shadow-kv transition-transform hover:scale-[1.03] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kv-ink"
                >
                  {loading ? <Loader2 size={24} className="animate-spin" /> : playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" className="ml-0.5" />}
                </button>
                <ControlButton label="Lagu berikutnya" onClick={() => nextTrack(false)}>
                  <SkipForward size={22} fill="currentColor" />
                </ControlButton>
                <ControlButton
                  label={repeat === 'one' ? 'Ulang satu lagu' : repeat === 'all' ? 'Ulang semua' : 'Ulang mati'}
                  active={repeat !== 'off'}
                  onClick={cycleRepeat}
                  className="hidden lg:flex"
                >
                  {repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
                </ControlButton>
              </div>

              <div className="mt-3 flex items-center gap-1 sm:hidden">
                <ControlButton label={shuffle ? 'Acak aktif' : 'Acak mati'} active={shuffle} onClick={toggleShuffle}>
                  <Shuffle size={17} />
                </ControlButton>
                <ControlButton
                  label={repeat === 'one' ? 'Ulang satu lagu' : repeat === 'all' ? 'Ulang semua' : 'Ulang mati'}
                  active={repeat !== 'off'}
                  onClick={cycleRepeat}
                >
                  {repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
                </ControlButton>
                <div className="ml-auto flex items-center gap-1">
                  <ControlButton label="Antrean" onClick={() => setNowPlayingTab('queue')}>
                    <ListMusic size={18} />
                  </ControlButton>
                  {!isYt && track.source !== 'spotify' && (
                    <ControlButton label="Unduh lagu" onClick={() => actions.download(track)}>
                      <Download size={18} />
                    </ControlButton>
                  )}
                  <ControlButton label={fav ? 'Hapus dari favorit' : 'Tambah ke favorit'} active={fav} onClick={() => actions.toggleLike(track)}>
                    <Heart size={18} fill={fav ? 'currentColor' : 'none'} />
                  </ControlButton>
                </div>
              </div>

              <div className="mt-4 hidden items-center gap-2 sm:flex">
                <ControlButton label={muted ? 'Bunyikan' : 'Bisukan'} onClick={toggleMute}>
                  {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </ControlButton>
                <Slider aria-label="Volume" className="max-w-[220px] flex-1" value={muted ? 0 : volume * 100} max={100} onChange={(e) => setVolume(Number(e.target.value) / 100)} />
                {!isYt && track.source !== 'spotify' && (
                  <ControlButton label="Unduh lagu" onClick={() => actions.download(track)}>
                    <Download size={17} />
                  </ControlButton>
                )}
                <ControlButton label="Antrean" onClick={() => setNowPlayingTab('queue')}>
                  <ListMusic size={17} />
                </ControlButton>
              </div>

              {(status === 'buffering' || status === 'error') && (
                <p role="status" className="mt-3 text-xs text-kv-ink-muted">
                  {status === 'error' ? 'Pemutaran terhenti. Tekan putar untuk mencoba lagi.' : 'Menunggu audio. Pemutaran akan lanjut setelah buffer siap.'}
                </p>
              )}
            </div>
          </div>

          {/* ---------------- right: lyrics / queue ---------------- */}
          <div className="flex min-w-0 flex-col sm:h-full sm:min-h-0">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
              <Tabs tabs={[{ value: 'lyrics', label: 'Lirik' }, { value: 'queue', label: 'Up Next' }]} active={tab} onChange={setNowPlayingTab} />
              <span aria-hidden="true" className="hidden h-px flex-1 bg-kv-line sm:block" />
              <span className="hidden font-mono text-[10px] tabular-nums text-kv-ink-muted sm:block">
                {Math.round(progress * 100)}%
              </span>
            </div>
            <div className="kv-scroll h-[46vh] overflow-y-auto sm:h-auto sm:min-h-0 sm:flex-1 sm:pr-1">
              {tab === 'lyrics' ? <LyricsView immersive /> : <QueueList />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
