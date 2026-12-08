import { useEffect } from 'react';
import { useMusicStore } from '../stores/music';
import { useSettingsStore } from '../stores/settings';
import { useArtColors } from '../hooks/useArtColors';

// Single ambient source for the whole deck: publishes the cover's sampled light
// as root CSS vars so every surface tints from it, and drifts a mesh behind the
// panel. Without art the vars clear to transparent and the deck stays monochrome.
export default function GlobalAmbient() {
  const art = useMusicStore((s) => s.currentTrack?.albumArt);
  const isPlaying = useMusicStore((s) => s.isPlaying);
  const ambientBackdrop = useSettingsStore((s) => s.ambientBackdrop);
  const colors = useArtColors(ambientBackdrop ? art : null);

  useEffect(() => {
    const root = document.documentElement;
    if (colors) {
      root.style.setProperty('--kv-ambient-a', colors.a);
      root.style.setProperty('--kv-ambient-b', colors.b);
      root.style.setProperty('--kv-ambient-c', colors.c);
    } else {
      root.style.removeProperty('--kv-ambient-a');
      root.style.removeProperty('--kv-ambient-b');
      root.style.removeProperty('--kv-ambient-c');
    }
  }, [colors]);

  useEffect(
    () => () => {
      const root = document.documentElement;
      root.style.removeProperty('--kv-ambient-a');
      root.style.removeProperty('--kv-ambient-b');
      root.style.removeProperty('--kv-ambient-c');
    },
    []
  );

  if (!ambientBackdrop) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="kv-mesh"
        data-paused={!isPlaying || undefined}
        style={{
          '--mesh-a': colors?.a,
          '--mesh-b': colors?.b,
          '--mesh-c': colors?.c,
          '--mesh-opacity': 0.9,
        }}
      />
    </div>
  );
}