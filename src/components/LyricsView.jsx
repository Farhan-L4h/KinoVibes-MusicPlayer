import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic2, RefreshCw, Pencil, Minus, Plus, Loader2, RotateCcw } from 'lucide-react';
import { useMusicStore } from '../stores/music';
import { useAuthStore } from '../stores/auth';
import { fetchLyrics, getLyricsOffset, setLyricsOffset } from '../services/lyricsApi';
import Ambient from './Ambient';
import Badge from './ui/Badge';
import EmptyState from './ui/EmptyState';
import Button from './ui/Button';
import Skeleton from './ui/Skeleton';
import ManualLyricsModal from './ManualLyricsModal';
import { cn } from '../lib/utils';

const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);

// The active line is split into one span per character so each one can light up
// on its own. Words stay grouped so wrapping still happens on word boundaries.
const LyricCharacters = ({ text }) => (
  <>
    {text.split(/(\s+)/).map((chunk, i) => {
      if (!chunk) return null;
      if (/^\s+$/.test(chunk)) return chunk;
      return (
        <span key={i} className="kv-lyric-word">
          {Array.from(chunk).map((char, j) => (
            <span key={j} className="kv-char" data-kv-char>
              {char}
            </span>
          ))}
        </span>
      );
    })}
  </>
);

const LyricsView = ({ immersive = false }) => {
  const track = useMusicStore((s) => s.currentTrack);
  const lyrics = useMusicStore((s) => s.lyrics);
  const activeIndex = useMusicStore((s) => s.currentLyricIndex);
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const user = useAuthStore((s) => s.user);
  const [state, setState] = useState('idle');
  const [editing, setEditing] = useState(false);
  const [offset, setOffset] = useState(0);
  const containerRef = useRef(null);
  const lineRefs = useRef([]);
  const scrollAnimation = useRef({ frame: 0, target: 0, lastTime: 0 });
  const requestId = useRef(0);
  const [follow, setFollow] = useState(true);

  const stopScrollAnimation = useCallback(() => {
    const animation = scrollAnimation.current;
    if (animation.frame) window.cancelAnimationFrame(animation.frame);
    animation.frame = 0;
    animation.lastTime = 0;
  }, []);

  const pauseAutoFollow = useCallback(() => {
    stopScrollAnimation();
    setFollow(false);
  }, [stopScrollAnimation]);

  const load = useCallback(
    async (force = false) => {
      if (!track) return;
      const id = ++requestId.current;
      setState('loading');
      try {
        const result = await fetchLyrics(track, { force });
        if (id !== requestId.current || useMusicStore.getState().currentTrack?.id !== track.id) return;
        useMusicStore.getState().setLyrics(result);
        setState(result?.synced?.length || result?.plain ? 'ready' : 'empty');
      } catch {
        if (id === requestId.current && useMusicStore.getState().currentTrack?.id === track.id) setState('error');
      }
    },
    [track]
  );

  useEffect(() => {
    if (!track) {
      setState('idle');
      return;
    }
    setFollow(true);
    setOffset(getLyricsOffset(track.id));
    const cached = useMusicStore.getState().lyrics;
    if (cached && (cached.synced?.length || cached.plain)) {
      setState('ready');
      return;
    }
    load();
    return () => { requestId.current += 1; };
  }, [track?.id, load]);

  // Auto-scroll: exponential glide towards the active line (no jitter).
  useEffect(() => {
    if (!follow || activeIndex < 0 || !lyrics?.synced?.length) {
      stopScrollAnimation();
      return;
    }
    const container = containerRef.current;
    const el = lineRefs.current[activeIndex];
    if (!container || !el) {
      stopScrollAnimation();
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    const animation = scrollAnimation.current;
    animation.target = target;

    if (reduced) {
      stopScrollAnimation();
      container.scrollTop = target;
      return;
    }
    if (animation.frame) return;

    animation.lastTime = performance.now();
    const tick = (time) => {
      const current = scrollAnimation.current;
      const elapsed = Math.min(time - current.lastTime, 32);
      current.lastTime = time;
      const remaining = current.target - container.scrollTop;

      if (Math.abs(remaining) < 0.5) {
        container.scrollTop = current.target;
        current.frame = 0;
        current.lastTime = 0;
        return;
      }
      container.scrollTop += remaining * (1 - Math.exp(-elapsed / 240));
      current.frame = window.requestAnimationFrame(tick);
    };
    animation.frame = window.requestAnimationFrame(tick);
  }, [activeIndex, lyrics, follow, stopScrollAnimation]);

  useEffect(() => () => stopScrollAnimation(), [stopScrollAnimation]);

  // Karaoke fill: every character of the active line has its own left-to-right
  // gradient (--kv-cf), written straight to the DOM so characters light up one
  // by one like Metrolist. rAF interpolates between the 500 ms store ticks, so
  // React never re-renders per frame.
  useEffect(() => {
    if (state !== 'ready' || !lyrics?.synced?.length || !track) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    let raf = 0;
    let lastTick = -1;
    let baseTime = 0;
    let baseStamp = 0;
    let paintedEl = null;
    let chars = [];
    let values = [];

    const reset = () => {
      for (const char of chars) char.style.removeProperty('--kv-cf');
      chars = [];
      values = [];
      paintedEl = null;
    };

    // React swaps the plain text of a line for per-character spans in the same
    // commit that makes it active, but a frame can land before that happens. If
    // no spans are found yet we leave paintedEl unset so the next frame retries
    // instead of caching an empty list and never animating the line.
    const capture = (el) => {
      const next = [...el.querySelectorAll('[data-kv-char]')];
      if (!next.length) return false;
      paintedEl = el;
      chars = next;
      values = new Array(next.length).fill(-1);
      return true;
    };

    const paint = (store, timeMs) => {
      const index = store.currentLyricIndex;
      const lines = store.lyrics?.synced || [];
      const el = lines[index] ? lineRefs.current[index] : null;
      if (paintedEl && paintedEl !== el) reset();
      if (!el || index < 0) return;
      if (paintedEl !== el && !capture(el)) return;
      const start = lines[index].timeMs;
      const end = lines[index + 1]?.timeMs ?? start + 5000;
      const span = Math.max(400, end - start);
      const total = chars.length;
      if (!total) return;
      const cursor = clamp01((timeMs - start) / span) * total;
      for (let i = 0; i < total; i += 1) {
        const raw = clamp01(cursor - i);
        // Only the character under the playhead changes per frame, so writing
        // the raw value costs one DOM write and keeps the fill continuous
        // instead of snapping in eighths.
        if (values[i] === raw) continue;
        values[i] = raw;
        chars[i].style.setProperty('--kv-cf', raw.toFixed(3));
      }
    };

    const tick = () => {
      const store = useMusicStore.getState();
      if (store.currentTime !== lastTick) {
        lastTick = store.currentTime;
        baseTime = store.currentTime;
        baseStamp = performance.now();
      }
      if (store.currentTrack?.id !== track.id || !store.lyrics?.synced?.length) return;
      const elapsed = store.isPlaying ? (performance.now() - baseStamp) / 1000 : 0;
      const timeMs = (baseTime + elapsed) * 1000 + getLyricsOffset(track.id) + (store.lyrics.baseOffsetMs || 0);
      paint(store, timeMs);
      raf = window.requestAnimationFrame(tick);
    };

    // Paint once synchronously so a paused track still shows the correct sweep
    // position before the first animation frame arrives.
    {
      const store = useMusicStore.getState();
      lastTick = store.currentTime;
      baseTime = store.currentTime;
      baseStamp = performance.now();
      paint(store, store.currentTime * 1000 + getLyricsOffset(track.id) + (store.lyrics?.baseOffsetMs || 0));
    }
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      reset();
    };
  }, [state, lyrics, track?.id, isPlaying]);

  const changeOffset = (delta) => {
    if (!track) return;
    const next = delta === null ? 0 : offset + delta;
    setLyricsOffset(track.id, next);
    setOffset(next);
    useMusicStore.getState()._syncLyricIndex(useMusicStore.getState().currentTime);
  };

  const jumpTo = (line) => {
    const total = offset + (lyrics?.baseOffsetMs || 0);
    useMusicStore.getState().seekTo(Math.max(0, (line.timeMs - total) / 1000));
    setFollow(true);
  };

  if (!track) {
    return (
      <EmptyState
        icon={Mic2}
        title="Belum ada lagu"
        description="Putar lagu dulu, lalu liriknya muncul di sini. Tersinkron bila tersedia."
      />
    );
  }

  const totalOffsetMs = offset + (lyrics?.baseOffsetMs || 0);
  const synced = lyrics?.synced?.length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5 px-1">
        <button
          type="button"
          className={cn(
            'flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors',
            follow
              ? 'border-kv-ink/15 bg-kv-ink/5 text-kv-ink'
              : 'border-transparent text-kv-ink-muted hover:bg-kv-muted hover:text-kv-ink'
          )}
          aria-pressed={follow}
          onClick={() => setFollow(!follow)}
        >
          {follow ? 'Jeda gulir otomatis' : 'Ikuti lirik'}
        </button>
        {lyrics?.source === 'user' && <Badge>Lirik kamu</Badge>}
        {lyrics?.source === 'lrclib' && <Badge>LRCLIB</Badge>}
        {synced ? <Badge tone="ink">Sync</Badge> : lyrics?.plain ? <Badge>Teks</Badge> : null}
        <div className="ml-auto flex items-center">
          <button
            type="button"
            onClick={() => load(true)}
            aria-label="Muat ulang lirik"
            title="Muat ulang lirik"
            className="flex h-9 w-9 items-center justify-center rounded-full text-kv-ink-muted transition-colors hover:bg-kv-muted hover:text-kv-ink"
          >
            <RefreshCw size={14} />
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Edit lirik manual"
            title="Edit lirik manual"
            className="flex h-9 w-9 items-center justify-center rounded-full text-kv-ink-muted transition-colors hover:bg-kv-muted hover:text-kv-ink"
          >
            <Pencil size={14} />
          </button>
        </div>
      </div>

      {!immersive && synced && (
        <div className="flex items-center gap-1 px-2 py-1">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-kv-ink-muted">Offset</span>
          <button
            type="button"
            onClick={() => changeOffset(-100)}
            aria-label="Lirik lebih lambat 100 milidetik"
            className="flex h-11 w-11 items-center justify-center rounded-full text-kv-ink-muted transition-colors hover:bg-kv-muted hover:text-kv-ink"
          >
            <Minus size={14} />
          </button>
          <span className="min-w-[72px] text-center font-mono text-xs font-bold">
            {totalOffsetMs > 0 ? '+' : ''}{totalOffsetMs} ms
          </span>
          <button
            type="button"
            onClick={() => changeOffset(100)}
            aria-label="Lirik lebih cepat 100 milidetik"
            className="flex h-11 w-11 items-center justify-center rounded-full text-kv-ink-muted transition-colors hover:bg-kv-muted hover:text-kv-ink"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={() => changeOffset(null)}
            aria-label="Reset offset"
            title="Reset offset"
            className="ml-auto flex h-11 w-11 items-center justify-center rounded-full text-kv-ink-muted transition-colors hover:bg-kv-muted hover:text-kv-ink"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      )}

      <div className={cn('relative isolate min-h-0 flex-1 overflow-hidden', !immersive && 'kv-lyric-stage kv-grain')}>
        {!immersive && <Ambient url={track?.albumArt} opacity={0.8} />}
        <div
          ref={containerRef}
          onWheel={pauseAutoFollow}
          onTouchStart={pauseAutoFollow}
          onKeyDown={(e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key)) pauseAutoFollow(); }}
          tabIndex={0}
          role="region"
          aria-label="Lirik lagu"
          className={cn(
            'kv-lyrics kv-scroll relative z-10 h-full overflow-y-auto',
            immersive ? 'px-0 pb-[30vh] pt-[30vh] sm:pt-[26vh]' : 'min-h-[300px] max-h-[65vh] px-4'
          )}
        >
          {state === 'loading' && (
            <div className="space-y-4 py-4">
              <Loader2 className="mx-auto animate-spin" size={24} />
              {['w-11/12', 'w-10/12', 'w-9/12', 'w-8/12', 'w-7/12', 'w-6/12'].map((w, i) => (
                <Skeleton key={i} className={`mx-auto h-5 ${w}`} />
              ))}
              <p className="text-center font-mono text-xs uppercase tracking-widest text-kv-ink-muted">Mencari lirik…</p>
            </div>
          )}

          {state === 'error' && (
            <EmptyState
              icon={Mic2}
              title="Gagal memuat lirik"
              description="Layanan lirik sedang tidak tersedia."
              action={<Button size="sm" onClick={() => load(true)}>Coba lagi</Button>}
              className="border-0 bg-transparent py-8"
            />
          )}

          {state === 'empty' && (
            <EmptyState
              icon={Mic2}
              title="Lirik tidak ditemukan"
              description={`Tidak ada lirik untuk "${track.title}". Kamu bisa menempelnya sendiri. Format LRC akan tersinkron otomatis.`}
              action={<Button size="sm" onClick={() => setEditing(true)}><Pencil size={14} /> Tambah lirik</Button>}
              className="border-0 bg-transparent py-8"
            />
          )}

          {state === 'ready' && synced && (
            <div className={cn('kv-fade', !immersive && 'py-[35%] sm:py-[25%]')}>
              {lyrics.synced.map((line, i) => {
                const active = i === activeIndex;
                const passed = i < activeIndex;
                const dist = Math.abs(i - activeIndex);
                // Metrolist's depth bands: one line away is near, two is mid,
                // everything further fades to background context.
                const band = active ? 'active' : dist === 1 ? 'near' : dist === 2 ? 'mid' : 'far';
                return (
                  <button
                    key={`${line.timeMs}-${i}`}
                    ref={(el) => { lineRefs.current[i] = el; }}
                    type="button"
                    onClick={() => jumpTo(line)}
                    className="kv-lyric-line"
                    data-active={active}
                    data-passed={passed}
                    data-band={band}
                    aria-current={active ? 'true' : undefined}
                  >
                    <span className="kv-lyric-text">
                      {active ? <LyricCharacters text={line.text} /> : line.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {state === 'ready' && !synced && lyrics?.plain && (
            <pre className="kv-fade whitespace-pre-wrap font-body text-base leading-relaxed">{lyrics.plain}</pre>
          )}
        </div>
      </div>

      <ManualLyricsModal
        open={editing}
        track={track}
        userId={user?.id}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          load(true);
        }}
      />
    </div>
  );
};

export default LyricsView;
