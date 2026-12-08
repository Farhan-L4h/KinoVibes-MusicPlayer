import {
  Sliders,
  Mic2,
  Sparkles,
  RotateCcw,
  Volume2,
  Sun,
  Moon,
  Tv,
  Music,
  AlignLeft,
  AlignCenter,
} from 'lucide-react';
import { useSettingsStore } from '../stores/settings';
import { useMusicStore } from '../stores/music';
import { useThemeStore } from '../hooks/useTheme';
import { toast } from '../stores/toast';
import { cn } from '../lib/utils';
import Button from '../components/ui/Button';

const QUALITY_OPTIONS = [
  { value: 'auto', label: 'Otomatis', hint: 'Ikuti kecepatan jaringan' },
  { value: 'high', label: 'Tinggi (HD)', hint: 'Kualitas audio/video terbaik' },
  { value: 'medium', label: 'Sedang', hint: 'Seimbang antara jernih & hemat' },
  { value: 'low', label: 'Hemat data', hint: 'Ringan untuk koneksi lambat' },
];

const LYRICS_STYLES = [
  {
    value: 'expressive',
    label: 'Ekspresif',
    hint: 'Animasi per-kata halus ala Metrolist + blur kedalaman',
  },
  {
    value: 'classic',
    label: 'Klasik',
    hint: 'Sorot satu baris penuh, tenang tanpa efek per-kata',
  },
  {
    value: 'minimal',
    label: 'Minimalis',
    hint: 'Kontras tinggi tanpa blur, fokus penuh pada teks',
  },
];

const LYRICS_SIZES = [
  { value: 'sm', label: 'Kecil' },
  { value: 'md', label: 'Sedang' },
  { value: 'lg', label: 'Besar' },
];

const SectionCard = ({ icon: Icon, title, description, children }) => (
  <section className="kv-card p-5 sm:p-6">
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-kv bg-kv-muted text-kv-ink">
        <Icon size={18} />
      </span>
      <div className="min-w-0">
        <h2 className="font-display text-sm sm:text-base">{title}</h2>
        <p className="mt-1 text-xs text-kv-ink-muted">{description}</p>
      </div>
    </div>
    <div className="mt-5 space-y-5">{children}</div>
  </section>
);

const ToggleRow = ({ label, hint, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <p className="text-sm font-semibold">{label}</p>
      <p className="mt-0.5 text-xs text-kv-ink-muted">{hint}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors',
        checked ? 'border-kv-ink bg-kv-ink' : 'border-kv-line-strong bg-kv-muted'
      )}
    >
      <span
        className={cn(
          'inline-block h-5 w-5 rounded-full transition-transform',
          checked ? 'translate-x-6 bg-kv-panel' : 'translate-x-1 bg-kv-ink-muted'
        )}
      />
    </button>
  </div>
);

const Settings = () => {
  const audioQuality = useSettingsStore((s) => s.audioQuality);
  const lyricsStyle = useSettingsStore((s) => s.lyricsStyle);
  const lyricsSize = useSettingsStore((s) => s.lyricsSize);
  const lyricsAlign = useSettingsStore((s) => s.lyricsAlign);
  const defaultPlayerMode = useSettingsStore((s) => s.defaultPlayerMode);
  const autoplay = useSettingsStore((s) => s.autoplay);
  const ambientBackdrop = useSettingsStore((s) => s.ambientBackdrop);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const resetSettings = useSettingsStore((s) => s.resetSettings);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);

  const applyPlayerMode = (mode) => {
    setSetting('defaultPlayerMode', mode);
    useMusicStore.getState().setPlayerMode(mode);
  };

  const handleReset = () => {
    resetSettings();
    toast.success('Pengaturan dikembalikan ke bawaan');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-kv-line pb-5">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-kv-ink-muted">
            Preferensi
          </p>
          <h1 className="mt-1.5 font-display text-xl leading-snug sm:text-2xl">Pengaturan</h1>
          <p className="mt-1 text-sm text-kv-ink-muted">
            Atur kualitas musik, gaya lirik, mode pemutar, dan tampilan aplikasi.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={handleReset}>
          <RotateCcw size={14} /> Reset bawaan
        </Button>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Audio & Playback */}
        <SectionCard
          icon={Volume2}
          title="Audio & Pemutaran"
          description="Kontrol kualitas streaming YouTube, mode dek, dan antrean otomatis."
        >
          <div>
            <p className="text-sm font-semibold">Kualitas streaming</p>
            <p className="mt-0.5 text-xs text-kv-ink-muted">
              Berlaku pada pemutar YouTube; file unggahan selalu diputar dalam kualitas asli.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {QUALITY_OPTIONS.map((opt) => {
                const active = audioQuality === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSetting('audioQuality', opt.value)}
                    aria-pressed={active}
                    className={cn(
                      'rounded-kv border p-3 text-left transition-colors',
                      active
                        ? 'border-kv-ink bg-kv-ink text-kv-panel'
                        : 'border-kv-line bg-kv-surface text-kv-ink hover:border-kv-line-strong'
                    )}
                  >
                    <span className="block font-mono text-xs font-bold">{opt.label}</span>
                    <span className={cn('mt-0.5 block text-[11px]', active ? 'text-kv-panel/75' : 'text-kv-ink-muted')}>
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-kv-line pt-4">
            <p className="text-sm font-semibold">Mode pemutar default (YouTube)</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => applyPlayerMode('music')}
                aria-pressed={defaultPlayerMode === 'music'}
                className={cn(
                  'flex min-h-11 items-center justify-center gap-2 rounded-kv border px-3 text-xs font-bold transition-colors',
                  defaultPlayerMode === 'music'
                    ? 'border-kv-ink bg-kv-ink text-kv-panel'
                    : 'border-kv-line bg-kv-surface text-kv-ink hover:border-kv-line-strong'
                )}
              >
                <Music size={15} /> Musik (Turntable)
              </button>
              <button
                type="button"
                onClick={() => applyPlayerMode('video')}
                aria-pressed={defaultPlayerMode === 'video'}
                className={cn(
                  'flex min-h-11 items-center justify-center gap-2 rounded-kv border px-3 text-xs font-bold transition-colors',
                  defaultPlayerMode === 'video'
                    ? 'border-kv-ink bg-kv-ink text-kv-panel'
                    : 'border-kv-line bg-kv-surface text-kv-ink hover:border-kv-line-strong'
                )}
              >
                <Tv size={15} /> Video 16:9
              </button>
            </div>
          </div>

          <div className="border-t border-kv-line pt-4">
            <ToggleRow
              label="Autoplay rekomendasi"
              hint="Putar lagu serupa otomatis saat antrean berakhir."
              checked={autoplay}
              onChange={(v) => setSetting('autoplay', v)}
            />
          </div>
        </SectionCard>

        {/* Lyrics Style */}
        <SectionCard
          icon={Mic2}
          title="Gaya Lirik"
          description="Sesuaikan gaya animasi, ukuran huruf, dan perataan lirik."
        >
          <div>
            <p className="text-sm font-semibold">Jenis animasi lirik</p>
            <div className="mt-2.5 space-y-2">
              {LYRICS_STYLES.map((opt) => {
                const active = lyricsStyle === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSetting('lyricsStyle', opt.value)}
                    aria-pressed={active}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-kv border px-3.5 py-2.5 text-left transition-colors',
                      active
                        ? 'border-kv-ink bg-kv-ink text-kv-panel'
                        : 'border-kv-line bg-kv-surface text-kv-ink hover:border-kv-line-strong'
                    )}
                  >
                    <div>
                      <span className="block font-mono text-xs font-bold">{opt.label}</span>
                      <span className={cn('mt-0.5 block text-[11px]', active ? 'text-kv-panel/75' : 'text-kv-ink-muted')}>
                        {opt.hint}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-kv-line pt-4">
            <div>
              <p className="text-xs font-semibold text-kv-ink-muted">Ukuran teks</p>
              <div className="mt-2 flex gap-1.5">
                {LYRICS_SIZES.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSetting('lyricsSize', opt.value)}
                    aria-pressed={lyricsSize === opt.value}
                    className={cn(
                      'flex-1 rounded-full border py-1.5 font-mono text-[11px] font-bold transition-colors',
                      lyricsSize === opt.value
                        ? 'border-kv-ink bg-kv-ink text-kv-panel'
                        : 'border-kv-line text-kv-ink hover:border-kv-line-strong'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-kv-ink-muted">Perataan</p>
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setSetting('lyricsAlign', 'left')}
                  aria-pressed={lyricsAlign === 'left'}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1 rounded-full border py-1.5 font-mono text-[11px] font-bold transition-colors',
                    lyricsAlign === 'left'
                      ? 'border-kv-ink bg-kv-ink text-kv-panel'
                      : 'border-kv-line text-kv-ink hover:border-kv-line-strong'
                  )}
                >
                  <AlignLeft size={13} /> Kiri
                </button>
                <button
                  type="button"
                  onClick={() => setSetting('lyricsAlign', 'center')}
                  aria-pressed={lyricsAlign === 'center'}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1 rounded-full border py-1.5 font-mono text-[11px] font-bold transition-colors',
                    lyricsAlign === 'center'
                      ? 'border-kv-ink bg-kv-ink text-kv-panel'
                      : 'border-kv-line text-kv-ink hover:border-kv-line-strong'
                  )}
                >
                  <AlignCenter size={13} /> Tengah
                </button>
              </div>
            </div>
          </div>

          {/* Mini live preview */}
          <div
            className={cn(
              'rounded-kv border border-kv-line bg-black p-4 text-white',
              lyricsAlign === 'center' ? 'text-center' : 'text-left'
            )}
          >
            <p className="font-mono text-[10px] uppercase tracking-widest text-white/45">Pratinjau</p>
            <p
              className={cn(
                'mt-2 font-bold leading-snug text-white/35',
                lyricsStyle !== 'minimal' && 'blur-[0.6px]',
                lyricsSize === 'sm' ? 'text-sm' : lyricsSize === 'lg' ? 'text-lg' : 'text-base'
              )}
            >
              I still see your shadows in my room
            </p>
            <p
              className={cn(
                'mt-1.5 font-bold leading-snug',
                lyricsSize === 'sm' ? 'text-base' : lyricsSize === 'lg' ? 'text-2xl' : 'text-xl'
              )}
            >
              {lyricsStyle === 'expressive' ? (
                <>
                  <span className="text-white">Can&apos;t take back </span>
                  <span className="text-white/40">the love that I gave you</span>
                </>
              ) : (
                <span className="text-white">Can&apos;t take back the love that I gave you</span>
              )}
            </p>
          </div>
        </SectionCard>

        {/* Appearance & Performance */}
        <SectionCard
          icon={Sparkles}
          title="Tampilan & Performa"
          description="Atur tema antarmuka dan efek visual latar belakang."
        >
          <div>
            <p className="text-sm font-semibold">Tema antarmuka</p>
            <p className="mt-0.5 text-xs text-kv-ink-muted">Pilih tema terang, gelap, atau ikuti sistem.</p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {[
                { value: 'system', label: 'Sistem' },
                { value: 'light', label: 'Terang', icon: Sun },
                { value: 'dark', label: 'Gelap', icon: Moon },
              ].map((opt) => {
                const active = theme === opt.value;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    aria-pressed={active}
                    className={cn(
                      'flex min-h-10 items-center justify-center gap-1.5 rounded-kv border font-mono text-xs font-bold transition-colors',
                      active
                        ? 'border-kv-ink bg-kv-ink text-kv-panel'
                        : 'border-kv-line bg-kv-surface text-kv-ink hover:border-kv-line-strong'
                    )}
                  >
                    {Icon && <Icon size={14} />}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-kv-line pt-4">
            <ToggleRow
              label="Latar ambient dinamis"
              hint="Warna sampul album menyatu ke latar belakang. Matikan untuk hemat baterai."
              checked={ambientBackdrop}
              onChange={(v) => setSetting('ambientBackdrop', v)}
            />
          </div>
        </SectionCard>

        {/* Quick info / shortcuts */}
        <SectionCard
          icon={Sliders}
          title="Pintasan Keyboard"
          description="Kontrol cepat saat mendengarkan di desktop."
        >
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            {[
              ['Space', 'Putar / Jeda'],
              ['← / →', 'Mundur / Maju 5 dtk'],
              ['M', 'Bisukan audio'],
              ['L', 'Buka lirik'],
              ['/', 'Fokus pencarian'],
              ['Esc', 'Tutup pemutar penuh'],
            ].map(([key, desc]) => (
              <div key={key} className="flex items-center justify-between gap-2 rounded-lg bg-kv-surface px-2.5 py-2">
                <span className="text-kv-ink-muted">{desc}</span>
                <kbd className="rounded border border-kv-line bg-kv-panel px-1.5 py-0.5 font-mono text-[10px] font-bold">
                  {key}
                </kbd>
              </div>
            ))}
          </dl>
        </SectionCard>
      </div>
    </div>
  );
};

export default Settings;
