import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Search } from 'lucide-react';
import { getPlays } from '../stores/music';
import { summarizePlays } from '../lib/stats';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';

const DAY = 86_400_000;
const startOfDay = (ts) => new Date(ts).setHours(0, 0, 0, 0);

const Stats = () => {
  const plays = useMemo(() => getPlays(), []);
  const summary = useMemo(() => summarizePlays(plays), [plays]);

  const days = useMemo(() => {
    const today = startOfDay(Date.now());
    return Array.from({ length: 7 }, (_, i) => {
      const start = today - (6 - i) * DAY;
      return {
        start,
        label: new Date(start).toLocaleDateString('id-ID', { weekday: 'short' }),
        count: plays.filter((p) => startOfDay(p?.at || 0) === start).length,
      };
    });
  }, [plays]);
  const peak = Math.max(1, ...days.map((d) => d.count));

  // Only rows written after the title was added carry `t`; older plays still
  // count for the totals and the artist ranking.
  const tracks = useMemo(() => {
    const counts = new Map();
    for (const p of plays) {
      const title = String(p?.t || '').trim();
      if (title) counts.set(title, (counts.get(title) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([title, count]) => ({ title, count }));
  }, [plays]);

  if (plays.length === 0) {
    return (
      <div className="mx-auto max-w-xl">
        <EmptyState
          icon={BarChart3}
          title="Belum ada statistik"
          description="Putar beberapa lagu dulu. Statistik muncul setelah riwayat putar terisi."
          action={
            <Link to="/search">
              <Button size="sm">
                <Search size={15} /> Cari musik
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const cards = [
    { label: 'Total putar', value: summary.total },
    { label: '7 hari terakhir', value: summary.week },
    { label: 'Artis teratas', value: summary.artists[0]?.name || '—' },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="border-b border-kv-line pb-5">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-kv-ink-muted">Aktivitas</p>
        <h1 className="mt-1.5 font-display text-xl leading-snug sm:text-2xl">Statistik</h1>
        <p className="mt-1 text-sm text-kv-ink-muted">Angka dari riwayat putar di perangkat ini.</p>
      </header>

      <div className="grid gap-2 sm:grid-cols-3">
        {cards.map(({ label, value }) => (
          <div key={label} className="rounded-kv border border-kv-line bg-kv-surface px-4 py-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-kv-ink-muted">{label}</p>
            <p className="mt-1 truncate font-display text-lg leading-snug">{value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-kv border border-kv-line bg-kv-surface p-4">
        <h2 className="font-display text-sm leading-relaxed">7 hari terakhir</h2>
        <div className="mt-4 flex h-32 items-end gap-2">
          {days.map((d) => (
            <div key={d.start} className="flex flex-1 flex-col items-center gap-2">
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full rounded-t bg-kv-ink"
                  style={{ height: `${Math.round((d.count / peak) * 100)}%`, minHeight: d.count ? 4 : 0 }}
                  title={`${d.count} putar`}
                />
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-kv-ink-muted">{d.label}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-kv border border-kv-line bg-kv-surface p-4">
          <h2 className="font-display text-sm leading-relaxed">Artis teratas minggu ini</h2>
          <ol className="mt-3 space-y-1.5">
            {summary.artists.map((a, i) => (
              <li key={a.name} className="flex items-center gap-3 text-sm">
                <span className="font-mono text-[11px] tabular-nums text-kv-ink-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                <span className="font-mono text-[11px] tabular-nums text-kv-ink-muted">{a.count}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-kv border border-kv-line bg-kv-surface p-4">
          <h2 className="font-display text-sm leading-relaxed">Lagu paling sering</h2>
          {tracks.length === 0 ? (
            <p className="mt-3 text-sm text-kv-ink-muted">Belum ada data lagu. Putar lagu baru untuk mengisinya.</p>
          ) : (
            <ol className="mt-3 space-y-1.5">
              {tracks.map((t, i) => (
                <li key={t.title} className="flex items-center gap-3 text-sm">
                  <span className="font-mono text-[11px] tabular-nums text-kv-ink-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className="font-mono text-[11px] tabular-nums text-kv-ink-muted">{t.count}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
};

export default Stats;
