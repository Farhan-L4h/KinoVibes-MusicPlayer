import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Disc3, Loader2, Music2, Play, Shuffle, UserRound } from 'lucide-react';
import { searchYouTube, ytItemToTrack } from '../services/ytApi';
import { searchMusic } from '../services/supabaseMusicApi';
import { buildAlbumList } from '../services/albumApi';
import { useAuthStore } from '../stores/auth';
import { useTrackActions } from '../hooks/useTrackActions';
import TrackRow from '../components/TrackRow';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { TrackRowSkeleton, CardSkeleton } from '../components/ui/Skeleton';

const norm = (value) => (value || '').toLowerCase().replace(/\s+/g, ' ').trim();

// "Tulus", "Tulus, Nadin" and "Tulus official" all belong to the same artist.
const sameName = (a, b) => {
  const left = norm(a);
  const right = norm(b);
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
};

const AlbumTile = ({ album, onOpen }) => (
  <button
    type="button"
    onClick={() => onOpen(album)}
    aria-label={`Buka album ${album.name}`}
    className="group min-w-0 overflow-hidden rounded-kv border border-kv-line bg-kv-surface text-left transition-colors hover:border-kv-ink"
  >
    <span className="relative block aspect-square w-full overflow-hidden bg-kv-muted">
      {album.coverArt ? (
        <img
          src={album.coverArt}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover grayscale transition-[filter] group-hover:grayscale-0 group-focus-visible:grayscale-0"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-kv-ink-muted">
          <Disc3 size={44} />
        </span>
      )}
      <span className="absolute right-2 top-2 rounded border border-kv-line bg-kv-panel px-1 font-mono text-[9px] uppercase text-kv-ink">
        {album.local ? 'Library' : 'YT'}
      </span>
    </span>
    <span className="block p-3">
      <span className="block truncate text-sm font-semibold leading-tight">{album.name}</span>
      <span className="mt-1 block truncate text-xs text-kv-ink-muted">{album.artist || 'Various Artists'}</span>
      <span className="mt-2 block font-mono text-[10px] text-kv-ink-muted">
        {album.count || 'Album'}
        {album.year ? ` · ${album.year}` : ''}
      </span>
    </span>
  </button>
);

const Artist = () => {
  const { name } = useParams();
  const artistName = (name || '').trim();
  const user = useAuthStore((s) => s.user);
  const actions = useTrackActions();

  const [tracks, setTracks] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [localTracks, setLocalTracks] = useState([]);
  const [profile, setProfile] = useState(null);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  const [openAlbum, setOpenAlbum] = useState(null);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumError, setAlbumError] = useState('');
  const albumRequest = useRef(0);

  useEffect(() => {
    if (!artistName) {
      setState('empty');
      return undefined;
    }
    let cancelled = false;
    setState('loading');
    setError('');

    (async () => {
      // ytApi keeps one shared search controller, so these run one after another
      // instead of cancelling each other.
      let songItems = [];
      let albumItems = [];
      let artistItems = [];
      let songError = '';
      try {
        songItems = await searchYouTube(artistName, 'song', 24);
      } catch (err) {
        if (cancelled) return;
        songError = err?.message || 'Lagu artis ini belum bisa dimuat.';
      }
      if (cancelled) return;
      try {
        albumItems = await searchYouTube(artistName, 'album', 24);
      } catch { /* album shelf is optional */ }
      if (cancelled) return;
      try {
        artistItems = await searchYouTube(artistName, 'artist', 4);
      } catch { /* header card is optional */ }

      let myTracks = [];
      if (user?.id) {
        try {
          const rows = await searchMusic(artistName, user.id, 40);
          myTracks = rows.filter((track) => sameName(track.artist, artistName));
        } catch { /* library is optional */ }
      }
      if (cancelled) return;

      const ytAlbums = albumItems
        .filter((item) => item?.title && (!item.artist || sameName(item.artist, artistName)))
        .map((item) => ({
          key: `yt:${item.browseId || item.title}`,
          name: item.title,
          artist: item.artist || artistName,
          coverArt: item.thumbnail || null,
          year: item.year || null,
          count: item.itemCount || null,
          local: false,
        }));

      const localAlbums = buildAlbumList([], myTracks).map((album) => ({
        key: `local:${album.name}`,
        name: album.name,
        artist: album.artist,
        coverArt: album.coverArt,
        year: album.year,
        count: `${album.trackCount} lagu`,
        local: true,
      }));

      const merged = [...ytAlbums];
      for (const album of localAlbums) {
        const match = merged.find((entry) => sameName(entry.name, album.name));
        if (!match) {
          merged.push(album);
          continue;
        }
        match.coverArt = match.coverArt || album.coverArt;
        match.count = album.count;
        match.local = true;
        match.key = album.key;
      }

      if (songError && !songItems.length && !merged.length) {
        setError(songError);
        setState('error');
        return;
      }

      setTracks(songItems.filter((item) => item?.videoId).map(ytItemToTrack));
      setAlbums(merged);
      setLocalTracks(myTracks);
      setProfile(artistItems.find((item) => sameName(item.title, artistName)) || artistItems[0] || null);
      setState(merged.length || songItems.length ? 'ready' : 'empty');
    })();

    return () => {
      cancelled = true;
    };
  }, [artistName, user?.id, retry]);

  const closeAlbum = () => {
    albumRequest.current += 1;
    setOpenAlbum(null);
    setAlbumError('');
    setAlbumLoading(false);
  };

  const openAlbumTracks = async (album) => {
    const requestId = albumRequest.current + 1;
    albumRequest.current = requestId;
    setAlbumError('');
    setAlbumLoading(!album.local);
    setOpenAlbum({ ...album, songs: [] });

    if (album.local) {
      const songs = localTracks.filter((track) => sameName(track.album, album.name));
      if (albumRequest.current === requestId) {
        setOpenAlbum({ ...album, songs });
        setAlbumLoading(false);
      }
      return;
    }

    try {
      const raw = await searchYouTube(`${album.name} ${artistName}`.trim(), 'song', 40);
      if (albumRequest.current !== requestId) return;
      const exact = raw.filter((item) => sameName(item.album, album.name));
      const songs = (exact.length ? exact : raw).filter((item) => item?.videoId).map(ytItemToTrack);
      setOpenAlbum({ ...album, songs });
    } catch (err) {
      if (albumRequest.current !== requestId) return;
      setAlbumError(err?.message || 'Daftar lagu album ini belum bisa dimuat.');
    } finally {
      if (albumRequest.current === requestId) setAlbumLoading(false);
    }
  };

  const avatar = profile?.thumbnail || null;
  const subscribers = profile?.subscribers || profile?.subtitle || '';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-kv-panel border border-kv-line bg-kv-surface p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
          <span className="block h-24 w-24 shrink-0 overflow-hidden rounded-full border border-kv-line bg-kv-muted sm:h-32 sm:w-32">
            {avatar ? (
              <img src={avatar} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-kv-ink-muted">
                <UserRound size={40} />
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-kv-ink-muted">Artis</p>
            <h1 className="mt-1 break-words font-display text-2xl leading-tight tracking-tight sm:text-4xl">
              {artistName || 'Artis'}
            </h1>
            <p className="mt-1.5 text-sm text-kv-ink-muted">
              {subscribers ||
                `${tracks.length} lagu${albums.length ? ` · ${albums.length} album` : ''}`}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => actions.playAll(tracks)} disabled={!tracks.length}>
                <Play size={16} /> Putar
              </Button>
              <Button variant="secondary" onClick={() => actions.shuffleAll(tracks)} disabled={!tracks.length}>
                <Shuffle size={16} /> Acak
              </Button>
            </div>
          </div>
        </div>
      </header>

      {state === 'loading' && (
        <div>
          <p className="mb-3 flex items-center gap-2 font-mono text-xs text-kv-ink-muted">
            <Loader2 size={14} className="animate-spin" /> Memuat {artistName}…
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => <CardSkeleton key={i} />)}
          </div>
          <div className="mt-6 space-y-2">
            {[...Array(4)].map((_, i) => <TrackRowSkeleton key={i} />)}
          </div>
        </div>
      )}

      {state === 'error' && (
        <EmptyState
          icon={Music2}
          title="Artis belum bisa dimuat"
          description={error}
          action={<Button size="sm" onClick={() => setRetry((n) => n + 1)}>Coba lagi</Button>}
        />
      )}

      {state === 'empty' && (
        <EmptyState
          icon={UserRound}
          title="Tidak ada hasil"
          description={`Tidak ada lagu atau album untuk "${artistName}" di YouTube Music.`}
        />
      )}

      {state === 'ready' && openAlbum && (
        <section className="rounded-kv-panel border border-kv-line bg-kv-surface p-3 sm:p-5">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={closeAlbum}
              aria-label="Tutup album"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-kv border border-kv-line bg-kv-panel hover:bg-kv-muted"
            >
              <ArrowLeft size={18} />
            </button>
            <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-kv border border-kv-line bg-kv-muted sm:h-20 sm:w-20">
              {openAlbum.coverArt ? (
                <img src={openAlbum.coverArt} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-kv-ink-muted">
                  <Disc3 size={26} />
                </span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-kv-ink-muted">Album</p>
              <h2 className="truncate font-display text-lg leading-tight sm:text-xl">{openAlbum.name}</h2>
              <p className="mt-0.5 truncate text-xs text-kv-ink-muted">
                {artistName}
                {openAlbum.year ? ` · ${openAlbum.year}` : ''}
                {openAlbum.count ? ` · ${openAlbum.count}` : ''}
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => actions.playAll(openAlbum.songs)}
              disabled={!openAlbum.songs.length || albumLoading}
            >
              <Play size={14} /> Putar
            </Button>
          </div>

          <div className="mt-4 space-y-1.5">
            {albumLoading && [...Array(4)].map((_, i) => <TrackRowSkeleton key={i} />)}
            {!albumLoading && albumError && (
              <p className="py-4 text-sm text-kv-ink-muted">{albumError}</p>
            )}
            {!albumLoading && !albumError && !openAlbum.songs.length && (
              <p className="py-4 text-sm text-kv-ink-muted">Belum ada lagu yang bisa ditampilkan untuk album ini.</p>
            )}
            {!albumLoading && !albumError && openAlbum.songs.map((track, i) => (
              <TrackRow key={track.id || `${track.videoId}-${i}`} track={track} index={i} list={openAlbum.songs} showAlbum={false} />
            ))}
          </div>
        </section>
      )}

      {state === 'ready' && albums.length > 0 && !openAlbum && (
        <section>
          <h2 className="mb-2.5 flex items-center gap-2 font-mono text-xs text-kv-ink-muted">
            <Disc3 size={14} /> Album
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {albums.map((album) => (
              <AlbumTile key={album.key} album={album} onOpen={openAlbumTracks} />
            ))}
          </div>
        </section>
      )}

      {state === 'ready' && tracks.length > 0 && (
        <section>
          <h2 className="mb-2.5 flex items-center justify-between gap-2 font-mono text-xs text-kv-ink-muted">
            <span className="flex items-center gap-2"><Music2 size={14} /> Lagu populer</span>
            <span>{tracks.length} lagu</span>
          </h2>
          <div className="space-y-1.5">
            {tracks.map((track, i) => (
              <TrackRow key={`${track.id}-${i}`} track={track} index={i} list={tracks} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default Artist;
