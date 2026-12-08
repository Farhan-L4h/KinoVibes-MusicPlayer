import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic2, RefreshCw, Pencil, Minus, Plus, Loader2, RotateCcw } from 'lucide-react';
import { useMusicStore } from '../stores/music';
import { useAuthStore } from '../stores/auth';
import { useSettingsStore } from '../stores/settings';
import { fetchLyrics, getLyricsOffset, setLyricsOffset } from '../services/lyricsApi';
import Ambient from './Ambient';
import Badge from './ui/Badge';
import EmptyState from './ui/EmptyState';
import Button from './ui/Button';
import Skeleton from './ui/Skeleton';
import ManualLyricsModal from './ManualLyricsModal';
import { cn } from '../lib/utils';

const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);

// Metrolist Expressive word-by-word rendering:
// Splits the active line into word spans (preserving spaces so natural wrapping works)
// instead of per-character spans. Word-level spans cut DOM nodes by ~5x and enable
// smooth left-to-right gradient sweep, subtle spring float (--kv-wy) and word glow.
const LyricExpressiveWords = ({ line, nextTimeMs }) => {
  if (line.words?.length) {
    return (
      <>
        {line.words.map((w, idx) => (
          <span key={idx}>
            <span
              className="kv-lyric-word"
              data-kv-word
              data-start={w.startMs}
              data-end={w.endMs}
            >
              {w.text}
            </span>
            {w.spaceAfter !== false && idx < line.words.length - 1 ? ' ' : ''}
          </span>
        ))}
      </>
    );
  }

  const tokens = line.text.split(/(\s+)/).filter(Boolean);
  const wordTokens = tokens.filter((t) => !/^\s+$/.test(t));
  const totalChars = Math.max(1, wordTokens.reduce((acc, w) => acc + w.length, 0));
  const start = line.timeMs;
  const lineEnd = line.endMs || nextTimeMs || start + 4200;
  const span = Math.max(500, lineEnd - start);
  const usableSpan = span * 0.92;
  let charCursor = 0;

  return (
    <>
      {tokens.map((chunk, i) => {
        if (/^\s+$/.test(chunk)) return chunk;
        const wStart = start + (charCursor / totalChars) * usableSpan;
        charCursor += chunk.length;
        const wEnd = start + (charCursor / totalChars) * usableSpan;
        return (
          <span
            key={i}
            className="kv-lyric-word"
            data-kv-word
            data-start={Math.round(wStart)}
            data-end={Math.round(Math.max(wStart + 140, wEnd))}
          >
            {chunk}
          </span>
        );
      })}
    </>
  );
};

const LyricsView = ({ immersive = false }) => {
  const track = useMusicStore((s) => s.currentTrack);
  const lyrics = useMusicStore((s) => s.lyrics);
  const activeIndex = useMusicStore((s) => s.currentLyricIndex);
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const user = useAuthStore((s) => s.user);
  const lyricsStyle = useSettingsStore((s) => s.lyricsStyle);
  const lyricsSize = useSettingsStore((s) => s.lyricsSize);
  const lyricsAlign = useSettingsStore((s) => s.lyricsAlign);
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

  // Metrolist Expressive word fill & spring float:
  // Each word of the active line has a soft left-to-right sweep (--kv-wf), a gentle
  // upward rise (--kv-wy) and subtle glow (--kv-wg) as the playhead sings through it.
  // rAF only runs while playing and skips frames if document is hidden.
  useEffect(() => {
    if (state !== 'ready' || !lyrics?.synced?.length || !track) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    let raf = 0;
    let lastLiveSec = -1;
    let smoothSec = 0;
    let lastFrameStamp = 0;
    let paintedEl = null;
    let words = [];
    let timings = [];
    let wfValues = [];

    const reset = () => {
      for (const word of words) {
        word.style.removeProperty('--kv-wf');
        word.style.removeProperty('--kv-wy');
        word.style.removeProperty('--kv-ws');
      }
      words = [];
      timings = [];
      wfValues = [];
      paintedEl = null;
    };

    const capture = (el) => {
      const next = [...el.querySelectorAll('[data-kv-word]')];
      if (!next.length) return false;
      paintedEl = el;
      words = next;
      timings = next.map((w) => ({
        start: Number(w.dataset.start) || 0,
        end: Number(w.dataset.end) || 0,
      }));
      wfValues = new Array(next.length).fill(-1);
      return true;
    };

    const paint = (store, timeMs) => {
      const index = store.currentLyricIndex;
      const lines = store.lyrics?.synced || [];
      const el = lines[index] ? lineRefs.current[index] : null;
      if (paintedEl && paintedEl !== el) reset();
      if (!el || index < 0) return;
      if (paintedEl !== el && !capture(el)) return;

      for (let i = 0; i < words.length; i += 1) {
        const { start, end } = timings[i];
        const span = Math.max(120, end - start);
        const progress = clamp01((timeMs - start) / span);
        // Smoothstep S-curve for silkier sweep without abrupt start/stop.
        const smooth = progress * progress * (3 - 2 * progress);
        if (Math.abs(wfValues[i] - smooth) < 0.002 && progress > 0 && progress < 1) continue;
        if (wfValues[i] === smooth) continue;
        wfValues[i] = smooth;

        const bell = Math.sin(smooth * Math.PI);
        const lift = -(bell * 2.6 + (smooth >= 0.999 ? 0.5 : 0));
        const scale = 1 + bell * 0.032;

        const node = words[i];
        node.style.setProperty('--kv-wf', smooth.toFixed(4));
        node.style.setProperty('--kv-wy', `${lift.toFixed(2)}px`);
        node.style.setProperty('--kv-ws', scale.toFixed(4));
      }
    };

    const tick = (now) => {
      if (document.hidden) {
        lastFrameStamp = now;
        raf = window.requestAnimationFrame(tick);
        return;
      }
      const store = useMusicStore.getState();
      if (store.currentTrack?.id !== track.id || !store.lyrics?.synced?.length) return;

      const dt = lastFrameStamp ? Math.min((now - lastFrameStamp) / 1000, 0.05) : 0;
      lastFrameStamp = now;

      const liveSec = store.getLiveTime ? store.getLiveTime() : store.currentTime;
      if (!store.isPlaying) {
        smoothSec = liveSec;
      } else if (lastLiveSec < 0 || Math.abs(liveSec - smoothSec) > 0.35) {
        // Snap immediately on first frame or explicit seek.
        smoothSec = liveSec;
      } else {
        // Advance continuously at frame rate and gently nudge toward live clock (zero micro-jumps).
        smoothSec += dt;
        const drift = liveSec - smoothSec;
        smoothSec += drift * 0.14;
      }
      lastLiveSec = liveSec;

      if (store.isPlaying) store._syncLyricIndex(smoothSec);
      const timeMs = smoothSec * 1000 + getLyricsOffset(track.id) + (store.lyrics.baseOffsetMs || 0);
      paint(useMusicStore.getState(), timeMs);
      if (store.isPlaying) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    {
      const store = useMusicStore.getState();
      const liveSec = store.getLiveTime ? store.getLiveTime() : store.currentTime;
      smoothSec = liveSec;
      lastLiveSec = liveSec;
      lastFrameStamp = performance.now();
      paint(store, liveSec * 1000 + getLyricsOffset(track.id) + (store.lyrics?.baseOffsetMs || 0));
      if (store.isPlaying) {
        raf = window.requestAnimationFrame(tick);
      }
    }
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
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
    <div className="group/lyrics flex h-full min-h-0 flex-col gap-2">
      <div
        className={cn(
          'flex flex-wrap items-center gap-1.5 px-1 transition-opacity duration-200',
          immersive && follow && 'opacity-35 hover:opacity-100 focus-within:opacity-100'
        )}
      >
        <button
          type="button"
          className={cn(
            'flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors',
            immersive
              ? follow
                ? 'border-white/15 bg-white/10 text-white'
                : 'border-white/30 bg-white text-black'
              : follow
                ? 'border-kv-ink/15 bg-kv-ink/5 text-kv-ink'
                : 'border-transparent text-kv-ink-muted hover:bg-kv-muted hover:text-kv-ink'
          )}
          aria-pressed={follow}
          onClick={() => setFollow(!follow)}
        >
          {follow ? 'Auto-scroll' : 'Ikuti lirik'}
        </button>
        {!immersive && lyrics?.source === 'user' && <Badge>Lirik kamu</Badge>}
        {!immersive && lyrics?.source === 'lrclib' && <Badge>LRCLIB</Badge>}
        {!immersive && (synced ? <Badge tone="ink">Sync</Badge> : lyrics?.plain ? <Badge>Teks</Badge> : null)}
        <div className="ml-auto flex items-center gap-0.5">
          {immersive && synced && (
            <div className="mr-1 hidden items-center gap-0.5 rounded-full border border-white/10 bg-white/8 px-1.5 py-0.5 sm:flex">
              <button
                type="button"
                onClick={() => changeOffset(-100)}
                aria-label="Lirik lebih lambat 100 milidetik"
                title="Offset -100ms"
                className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
              >
                <Minus size={11} />
              </button>
              <span className="min-w-[52px] text-center font-mono text-[10px] tabular-nums text-white/80">
                {totalOffsetMs > 0 ? '+' : ''}{totalOffsetMs}ms
              </span>
              <button
                type="button"
                onClick={() => changeOffset(100)}
                aria-label="Lirik lebih cepat 100 milidetik"
                title="Offset +100ms"
                className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
              >
                <Plus size={11} />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => load(true)}
            aria-label="Muat ulang lirik"
            title="Muat ulang lirik"
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
              immersive ? 'text-white/65 hover:bg-white/12 hover:text-white' : 'text-kv-ink-muted hover:bg-kv-muted hover:text-kv-ink'
            )}
          >
            <RefreshCw size={14} />
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Edit lirik manual"
            title="Edit lirik manual"
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full transition-colors',
              immersive ? 'text-white/65 hover:bg-white/12 hover:text-white' : 'text-kv-ink-muted hover:bg-kv-muted hover:text-kv-ink'
            )}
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
          data-style={lyricsStyle}
          data-size={lyricsSize}
          data-align={lyricsAlign}
          className={cn(
            'kv-lyrics relative z-10 h-full overflow-y-auto overflow-x-hidden',
            immersive ? 'kv-no-scrollbar px-1 pb-[30vh] pt-[30vh] sm:pt-[26vh]' : 'kv-scroll min-h-[300px] max-h-[65vh] px-4'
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
                      {active && lyricsStyle === 'expressive' ? (
                        <LyricExpressiveWords line={line} nextTimeMs={lyrics.synced[i + 1]?.timeMs} />
                      ) : (
                        line.text
                      )}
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
