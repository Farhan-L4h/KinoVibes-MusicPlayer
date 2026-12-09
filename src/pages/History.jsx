import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { History as HistoryIcon, Play, Search, Trash2 } from 'lucide-react';
import { clearRecentTracks, getPlays, getRecentTracks, useMusicStore } from '../stores/music';
import { summarizePlays } from '../lib/stats';
import TrackRow from '../components/TrackRow';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import { useTrackActions } from '../hooks/useTrackActions';

const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const dayLabel = (timestamp) => {
  const day = startOfDay(timestamp);
  const today = startOfDay(Date.now());
  if (day === today) return 'Hari ini';
  if (day === today - 86_400_000) return 'Kemarin';
  return new Date(timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
};

const timeLabel = (timestamp) =>
  new Date(timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

const History = () => {
  const currentTrack = useMusicStore((s) => s.currentTrack);
  const actions = useTrackActions();
  const [tracks, setTracks] = useState(() => getRecentTracks());

  // Refresh from storage whenever the active track changes.
  useEffect(() => {
    setTracks(getRecentTracks());
  }, [currentTrack?.id]);

  const summary = summarizePlays(getPlays());

  const groups = useMemo(() => {
    const map = new Map();
    for (const track of tracks) {
      const label = dayLabel(track.savedAt || Date.now());
      if (!map.has(label)) map.set(label, []);
      map.get(label).push(track);
    }
    return [...map.entries()];
  }, [tracks]);

  const clear = () => {
    clearRecentTracks();
    setTracks([]);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-kv-line pb-5">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-kv-ink-muted">Aktivitas</p>
          <h1 className="mt-1.5 font-display text-xl leading-snug sm:text-2xl">Riwayat Putar</h1>
          <p className="mt-1 text-sm text-kv-ink-muted">
            {tracks.length > 0 ? `${tracks.length} lagu terakhir yang kamu putar.` : 'Belum ada lagu yang diputar.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tracks.length > 0 && (
            <Button size="sm" variant="secondary" onClick={() => actions.playAll(tracks)}>
              <Play size={15} fill="currentColor" /> Putar semua
            </Button>
          )}
          {tracks.length > 0 && (
            <Button size="sm" variant="ghost" onClick={clear}>
              <Trash2 size={15} /> Bersihkan
            </Button>
          )}
        </div>
      </header>

      {summary.week > 0 && (
        <section className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-kv border border-kv-line bg-kv-surface px-4 py-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-kv-ink-muted">7 hari</p>
            <p className="font-display text-lg leading-snug">{summary.week} putar</p>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-kv-ink-muted">Paling sering</p>
            <p className="truncate text-sm">
              {summary.artists.map((a) => `${a.name} (${a.count})`).join(' · ')}
            </p>
          </div>
        </section>
      )}

      {tracks.length === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title="Riwayat masih kosong"
          description="Setiap lagu yang kamu putar akan tercatat di sini, jadi kamu bisa menemukan kembali lagu yang tadi kamu dengar."
          action={
            <Link to="/search">
              <Button size="sm">
                <Search size={15} /> Cari musik
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-7">
          {groups.map(([label, items]) => (
            <section key={label}>
              <div className="mb-2 flex items-center gap-3">
                <h2 className="font-display text-sm leading-relaxed">{label}</h2>
                <span aria-hidden="true" className="h-px flex-1 bg-kv-line" />
                <span className="font-mono text-[11px] text-kv-ink-muted">{items.length}</span>
              </div>
              <div className="space-y-1.5">
                {items.map((track, i) => (
                  <div key={`${track.id}-${track.savedAt}`} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <TrackRow track={track} index={i} list={items} />
                    </div>
                    <span className="hidden w-12 shrink-0 text-right font-mono text-[11px] tabular-nums text-kv-ink-muted sm:block">
                      {timeLabel(track.savedAt || Date.now())}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

export default History;
