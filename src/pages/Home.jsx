import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Upload,
  ArrowRight,
  Heart,
  ListMusic,
  Library as LibraryIcon,
  Tv,
  Music,
  Play,
  Loader2,
  Maximize2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuthStore, selectIsAdmin } from '../stores/auth';
import { useMusicStore, getRecentTracks } from '../stores/music';
import { usePlaylistStore } from '../stores/playlist';
import { useFavoritesStore } from '../stores/favorites';
import { getUserMusic, transformMusicData, getTopPlayed } from '../services/supabaseMusicApi';
import { getUserAlbums, buildAlbumList, sortAlbums, getAlbumTracks } from '../services/albumApi';
import { getPlaylistWithTracks } from '../services/supabasePlaylistApi';
import { useTrackActions } from '../hooks/useTrackActions';
import { registerVideoSlot, unregisterVideoSlot } from '../player/videoSlot';
import Turntable from '../components/player/Turntable';
import Ambient from '../components/Ambient';
import Transport from '../components/player/Transport';
import TrackCard from '../components/TrackCard';
import TrackRow from '../components/TrackRow';
import AlbumCard from '../components/AlbumCard';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { TrackRowSkeleton } from '../components/ui/Skeleton';
import { toast } from '../stores/toast';
import { cn } from '../lib/utils';

const GENRE_PILLS = ['Pop Indonesia', 'Indie lokal', 'Lo-fi beats', 'K-Pop', 'Rock klasik', 'Jazz santai', 'Electronic'];

const sourceBadge = (track) => {
  if (!track) return '';
  if (track.genre) return track.genre;
  if (track.source === 'youtube') return 'YouTube';
  if (track.source === 'spotify') return 'Spotify';
  return 'Upload';
};

const SectionHeader = ({ title, to, linkLabel = 'Lihat semua' }) => (
  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
    <h2 className="font-display text-sm sm:text-base">{title}</h2>
    {to && (
      <Link
        to={to}
        className="inline-flex min-h-10 items-center gap-1 font-mono text-xs text-kv-ink-muted underline-offset-4 hover:text-kv-ink hover:underline"
      >
        {linkLabel} <ArrowRight size={13} aria-hidden="true" />
      </Link>
    )}
  </div>
);

const Home = () => {
  const navigate = useNavigate();
  const userId = useAuthStore((s) => s.user?.id);
  const isAdmin = useAuthStore(selectIsAdmin);
  const currentTrack = useMusicStore((s) => s.currentTrack);
  const nowPlayingOpen = useMusicStore((s) => s.nowPlayingOpen);
  const playerMode = useMusicStore((s) => s.playerMode);
  const setPlayerMode = useMusicStore((s) => s.setPlayerMode);
  const deckRef = useRef(null);
  const shelfRef = useRef(null);
  const { playlists, loading: playlistsLoading, error: playlistsError, loadUserPlaylists } = usePlaylistStore();
  const favorites = useFavoritesStore((s) => s.tracks);
  const favoritesLoadedFor = useFavoritesStore((s) => s.loadedFor);
  const isFavorite = useFavoritesStore((s) => s.isFavorite);
  const actions = useTrackActions();
  const [tracks, setTracks] = useState([]);
  const [topPlayed, setTopPlayed] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [playingPlaylistId, setPlayingPlaylistId] = useState(null);
  const [shelfTab, setShelfTab] = useState('recent'); // 'recent' | 'frequent' | 'recommend'

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const [music, albumRows, played] = await Promise.all([
          getUserMusic(userId),
          getUserAlbums(userId).catch(() => []),
          getTopPlayed(userId).catch(() => []),
        ]);
        if (cancelled) return;
        setTracks(music);
        setTopPlayed(played);
        setAlbums(sortAlbums(buildAlbumList(albumRows, music), 'newest'));
      } catch {
        if (!cancelled) setError('Library belum bisa dimuat. Periksa koneksi lalu coba lagi.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, retry]);

  const recent = useMemo(() => {
    void currentTrack?.id;
    return getRecentTracks().slice(0, 12);
  }, [currentTrack?.id]);

  const liked = currentTrack && isFavorite(currentTrack);

  useEffect(() => {
    if (currentTrack?.source !== 'youtube' || nowPlayingOpen) return undefined;
    if (playerMode === 'video') {
      const el = deckRef.current;
      registerVideoSlot(el, 2);
      return () => unregisterVideoSlot(el);
    }
    unregisterVideoSlot(deckRef.current);
    return undefined;
  }, [currentTrack?.source, currentTrack?.id, nowPlayingOpen, playerMode]);

  const frequent = useMemo(() => topPlayed.slice(0, 10), [topPlayed]);
  const recommendations = useMemo(() => {
    if (!topPlayed.length) return [];
    const seeds = topPlayed.slice(0, 5);
    const artists = new Set(seeds.map((t) => (t.artist || '').toLowerCase()).filter(Boolean));
    const genres = new Set(seeds.map((t) => (t.genre || '').toLowerCase()).filter(Boolean));
    const frequentIds = new Set(topPlayed.map((t) => t.id));
    return tracks
      .filter((t) => t.id !== currentTrack?.id && !frequentIds.has(t.id))
      .map((t) => {
        let score = 0;
        if (artists.has((t.artist || '').toLowerCase())) score += 2;
        if (genres.has((t.genre || '').toLowerCase())) score += 1;
        return { t, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (b.t.playCount || 0) - (a.t.playCount || 0))
      .slice(0, 10)
      .map((x) => x.t);
  }, [topPlayed, tracks, currentTrack?.id]);

  const shelfFeeds = useMemo(() => {
    const list = [{ id: 'recent', label: 'Baru diputar', items: recent }];
    if (frequent.length > 0) list.push({ id: 'frequent', label: 'Sering diputar', items: frequent });
    if (recommendations.length > 0) list.push({ id: 'recommend', label: 'Untukmu', items: recommendations });
    return list;
  }, [recent, frequent, recommendations]);

  const activeFeed = shelfFeeds.find((f) => f.id === shelfTab) || shelfFeeds[0];

  const scrollShelf = (dir) => {
    shelfRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const playAlbum = async (album) => {
    try {
      const rows = await getAlbumTracks(userId, album.name);
      const list = rows.map(transformMusicData).filter((t) => t && t.source !== 'youtube');
      if (!list.length) {
        toast.info('Album ini belum punya lagu upload.');
        return;
      }
      actions.playAll(list);
    } catch {
      toast.error('Gagal memutar album');
    }
  };

  const playPlaylist = async (playlist) => {
    if (playingPlaylistId === playlist.id) return;
    setPlayingPlaylistId(playlist.id);
    try {
      const full = await getPlaylistWithTracks(playlist.id);
      const list = (full?.tracks || []).map(transformMusicData).filter(Boolean);
      if (!list.length) {
        toast.info('Playlist ini masih kosong.');
        return;
      }
      actions.playAll(list);
    } catch {
      toast.error('Gagal memutar playlist');
    } finally {
      setPlayingPlaylistId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      {/* Main hero fold — balanced two-column deck inspired by Music2D */}
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,44fr)_minmax(0,56fr)] lg:gap-10">
        {/* Left: Turntable / Video deck + Track metadata + Waveform + Transport */}
        <section className="min-w-0" aria-label="Pemutar musik">
          <div
            className="relative isolate overflow-hidden rounded-kv-lg"
            inert={!currentTrack || undefined}
            aria-hidden={!currentTrack}
          >
            <Ambient url={currentTrack?.albumArt} opacity={0.35} />
            {playerMode === 'video' && currentTrack?.source === 'youtube' ? (
              <div
                ref={deckRef}
                className="relative z-10 w-full overflow-hidden rounded-kv-lg bg-black shadow-kv-lg ring-1 ring-kv-line/60"
                style={{ aspectRatio: '16/9' }}
              />
            ) : (
              <div ref={deckRef} className="relative z-10">
                <Turntable track={currentTrack} />
              </div>
            )}
            {currentTrack?.source === 'youtube' && (
              <div className="absolute right-3 top-3 z-20 flex items-center rounded-full border border-kv-line bg-kv-panel/90 p-0.5 shadow-sm backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setPlayerMode('music')}
                  className={cn(
                    'flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors',
                    playerMode === 'music' ? 'bg-kv-ink font-bold text-kv-panel shadow-sm' : 'text-kv-ink-muted hover:text-kv-ink'
                  )}
                >
                  <Music size={11} aria-hidden="true" />
                  <span>Musik</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlayerMode('video')}
                  className={cn(
                    'flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors',
                    playerMode === 'video' ? 'bg-kv-ink font-bold text-kv-panel shadow-sm' : 'text-kv-ink-muted hover:text-kv-ink'
                  )}
                >
                  <Tv size={11} aria-hidden="true" />
                  <span>Video</span>
                </button>
              </div>
            )}
          </div>

          {currentTrack ? (
            <div className="mt-5 sm:mt-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h1 className="break-words font-display text-xl leading-snug sm:text-2xl">{currentTrack.title}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-kv-ink px-3 py-0.5 font-mono text-[11px] font-bold text-kv-panel">
                      {sourceBadge(currentTrack)}
                    </span>
                    <Link
                      to={`/artist/${encodeURIComponent(currentTrack.artist || 'Unknown Artist')}`}
                      className="truncate text-sm text-kv-ink-muted underline-offset-2 hover:text-kv-ink hover:underline"
                    >
                      {currentTrack.artist}
                    </Link>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => actions.toggleLike(currentTrack)}
                    aria-label={liked ? 'Hapus dari favorit' : 'Tambah ke favorit'}
                    aria-pressed={!!liked}
                    className="kv-press flex h-10 w-10 items-center justify-center rounded-full border border-kv-line hover:bg-kv-surface"
                  >
                    <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.openAddToPlaylist(currentTrack)}
                    aria-label="Tambah ke playlist"
                    title="Tambah ke playlist"
                    className="kv-press flex h-10 w-10 items-center justify-center rounded-full border border-kv-line hover:bg-kv-surface"
                  >
                    <ListMusic size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => useMusicStore.getState().setNowPlayingOpen(true, 'lyrics')}
                    aria-label="Buka layar penuh & lirik"
                    title="Layar penuh & lirik"
                    className="kv-press flex h-10 w-10 items-center justify-center rounded-full border border-kv-line hover:bg-kv-surface"
                  >
                    <Maximize2 size={15} />
                  </button>
                </div>
              </div>
              <div className="mt-5 sm:mt-6">
                <Transport waveform />
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              <h1 className="font-display text-xl leading-relaxed sm:text-2xl">Belum ada lagu dipilih.</h1>
              <p className="max-w-sm text-sm leading-relaxed text-kv-ink-muted">
                Pilih dari koleksimu atau cari musik untuk mulai mendengarkan.
              </p>
              <Button onClick={() => navigate('/search')}>
                <Search size={16} /> Cari lagu
              </Button>
            </div>
          )}
        </section>

        {/* Right: Categories + 1 Focused Card Shelf + Favorite Playlists in the fold */}
        <div className="kv-stagger min-w-0 space-y-6">
          <section>
            <div className="flex items-end justify-between gap-3">
              <h2 className="font-display text-2xl leading-tight sm:text-[1.75rem]">
                Kategori
                <br />
                Musik
              </h2>
              <Link
                to="/search"
                className="inline-flex min-h-10 items-center font-mono text-xs font-bold text-kv-ink underline underline-offset-4 hover:opacity-75"
              >
                Lihat semua
              </Link>
            </div>

            {/* Interactive feed pills + quick genre search pills — wrapped cleanly, no clipped text */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {shelfFeeds.map((feed) => {
                const active = activeFeed.id === feed.id;
                return (
                  <button
                    key={feed.id}
                    type="button"
                    onClick={() => setShelfTab(feed.id)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 py-1 font-mono text-xs font-bold transition-colors',
                      active
                        ? 'border-kv-ink bg-kv-ink text-kv-panel'
                        : 'border-kv-line-strong text-kv-ink hover:bg-kv-ink hover:text-kv-panel'
                    )}
                  >
                    {feed.label}
                  </button>
                );
              })}
              {GENRE_PILLS.map((q) => (
                <Link
                  key={q}
                  to={`/search?q=${encodeURIComponent(q)}&src=yt`}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-kv-line-strong px-3.5 py-1 font-mono text-xs font-bold text-kv-ink transition-colors hover:bg-kv-ink hover:text-kv-panel"
                >
                  {q}
                </Link>
              ))}
            </div>

            {/* Primary single shelf directly beneath categories with desktop scroll arrows */}
            <div className="mt-4">
              {activeFeed.items.length > 0 ? (
                <div className="group/shelf relative">
                  <div ref={shelfRef} className="kv-no-scrollbar flex gap-3.5 overflow-x-auto pb-1">
                    {activeFeed.items.map((t) => (
                      <TrackCard
                        key={t.id}
                        track={t}
                        width="w-36 sm:w-40"
                        onPlay={() => actions.play(t, activeFeed.items)}
                      />
                    ))}
                  </div>
                  {activeFeed.items.length > 3 && (
                    <>
                      <button
                        type="button"
                        onClick={() => scrollShelf(-1)}
                        aria-label="Geser ke kiri"
                        className="kv-press absolute left-1.5 top-[38%] hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-kv-line bg-kv-panel/90 text-kv-ink opacity-0 shadow-kv backdrop-blur-sm transition-opacity hover:bg-kv-ink hover:text-kv-panel group-hover/shelf:opacity-100 focus-visible:opacity-100 sm:flex"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollShelf(1)}
                        aria-label="Geser ke kanan"
                        className="kv-press absolute right-1.5 top-[38%] hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-kv-line bg-kv-panel/90 text-kv-ink opacity-0 shadow-kv backdrop-blur-sm transition-opacity hover:bg-kv-ink hover:text-kv-panel group-hover/shelf:opacity-100 focus-visible:opacity-100 sm:flex"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="rounded-kv border border-kv-line bg-kv-surface/50 p-5">
                  <p className="text-sm text-kv-ink-muted">Lagu yang kamu putar akan muncul di sini.</p>
                  <Link
                    to="/search"
                    className="mt-2 inline-flex min-h-10 items-center font-mono text-xs font-bold underline underline-offset-4"
                  >
                    Cari musik pertama →
                  </Link>
                </div>
              )}
            </div>
          </section>

          {/* Favorite Playlists right in the main viewport */}
          <section>
            <SectionHeader title={`Playlist Favorit (${playlists.length})`} to="/playlists" />
            <div className="space-y-2">
              <div className="flex min-h-16 items-center gap-3 rounded-kv border border-kv-line/70 bg-kv-surface/50 px-3 py-2 transition-colors hover:border-kv-line-strong hover:bg-kv-surface">
                <Link to="/favorites" className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-kv bg-kv-muted text-kv-ink">
                    <Heart size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">Lagu favorit</span>
                    <span className="block font-mono text-xs text-kv-ink-muted">
                      {favoritesLoadedFor === userId ? `${favorites.length} lagu disimpan` : 'Koleksi lagu yang kamu sukai'}
                    </span>
                  </span>
                </Link>
                {favorites.length > 0 && (
                  <button
                    type="button"
                    onClick={() => actions.playAll(favorites)}
                    aria-label="Putar lagu favorit"
                    className="kv-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-kv-line-strong text-kv-ink hover:bg-kv-ink hover:text-kv-panel"
                  >
                    <Play size={15} className="ml-0.5" fill="currentColor" />
                  </button>
                )}
              </div>

              {playlistsLoading && !playlists.length && (
                <p role="status" className="py-3 text-sm text-kv-ink-muted">
                  Memuat playlist…
                </p>
              )}
              {playlistsError && (
                <div role="alert" className="py-3 text-sm">
                  <p>Playlist belum bisa dimuat.</p>
                  <Button size="sm" variant="ghost" onClick={() => loadUserPlaylists(userId).catch(() => {})}>
                    Coba lagi
                  </Button>
                </div>
              )}

              {playlists.slice(0, 4).map((p) => {
                const cover = p.cover_image || p.coverImage;
                const count = p.trackCount ?? p.track_count ?? p.tracks?.length ?? 0;
                const busy = playingPlaylistId === p.id;
                return (
                  <div
                    key={p.id}
                    className="flex min-h-16 items-center gap-3 rounded-kv border border-kv-line/70 bg-kv-surface/50 px-3 py-2 transition-colors hover:border-kv-line-strong hover:bg-kv-surface"
                  >
                    <Link to={`/playlists/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-kv bg-kv-muted text-kv-ink">
                        {cover ? (
                          <img src={cover} alt="" decoding="async" className="h-full w-full object-cover" />
                        ) : (
                          <ListMusic size={20} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{p.name}</span>
                        <span className="block font-mono text-xs text-kv-ink-muted">{count} lagu di daftar ini</span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => playPlaylist(p)}
                      aria-label={`Putar playlist ${p.name}`}
                      className="kv-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-kv-line-strong text-kv-ink hover:bg-kv-ink hover:text-kv-panel disabled:opacity-50"
                    >
                      {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} className="ml-0.5" fill="currentColor" />}
                    </button>
                  </div>
                );
              })}
            </div>
            {!playlistsLoading && !playlistsError && !playlists.length && (
              <Link to="/playlists" className="mt-2 inline-flex min-h-10 items-center text-sm underline underline-offset-4">
                Buat playlist pertamamu
              </Link>
            )}
          </section>
        </div>
      </div>

      {/* Below the fold: Personal library & albums */}
      <section className="mt-10 border-t border-kv-line pt-6">
        <SectionHeader title="Lagu kamu" to="/library" />
        {loading ? (
          <div className="space-y-2" role="status" aria-label="Memuat library">
            {[...Array(4)].map((_, i) => (
              <TrackRowSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={LibraryIcon}
            title="Library belum tersedia"
            description={error}
            action={
              <Button size="sm" onClick={() => setRetry((n) => n + 1)}>
                Coba lagi
              </Button>
            }
          />
        ) : !tracks.length ? (
          <EmptyState
            icon={isAdmin ? Upload : LibraryIcon}
            title="Library masih kosong"
            description={
              isAdmin
                ? 'Upload lagu milikmu atau cari musik untuk mengisi koleksi.'
                : 'Cari musik untuk mulai mendengarkan dan simpan ke favorit atau playlist.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {isAdmin && (
                  <Button size="sm" onClick={() => navigate('/upload')}>
                    <Upload size={15} /> Upload lagu
                  </Button>
                )}
                <Button size="sm" variant={isAdmin ? 'secondary' : 'primary'} onClick={() => navigate('/search')}>
                  <Search size={15} /> Cari musik
                </Button>
              </div>
            }
          />
        ) : (
          <div className="space-y-1">
            {tracks.slice(0, 6).map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} list={tracks} />
            ))}
          </div>
        )}
      </section>

      {!loading && !error && albums.length > 0 && (
        <section className="mt-8">
          <SectionHeader title="Album kamu" to="/library?tab=albums" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {albums.slice(0, 4).map((a) => (
              <AlbumCard
                key={a.id}
                album={a}
                onClick={() => navigate(`/library?tab=albums&album=${encodeURIComponent(a.name)}`)}
                onPlay={() => playAlbum(a)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default Home;
