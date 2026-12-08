import { useEffect, useRef, useState } from 'react';
import { useSettingsStore } from '../../stores/settings';
import Ambient from '../Ambient';

// Full-screen backdrop made from the cover art itself, like Metrolist desktop.
// The cover is drawn into a tiny 40x40 canvas and stretched to the viewport:
// bilinear upscaling already looks blurred, so the CSS blur on top can stay
// small and static. That costs one small bitmap instead of a full-resolution
// image with a huge blur radius. Two canvases crossfade between tracks.
const SIZE = 40;

export default function CoverBackdrop({ url }) {
  const ambientBackdrop = useSettingsStore((s) => s.ambientBackdrop);
  const canvasA = useRef(null);
  const canvasB = useRef(null);
  const frontRef = useRef(0);
  const [front, setFront] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!url || !ambientBackdrop) {
      setReady(false);
      return undefined;
    }
    let alive = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!alive) return;
      const next = 1 - frontRef.current;
      const canvas = (next === 0 ? canvasA : canvasB).current;
      const ctx = canvas?.getContext('2d');
      if (!ctx) return;
      // Centre-crop to a square so wide YouTube frames fill the same way.
      const side = Math.min(img.naturalWidth, img.naturalHeight) || 1;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.drawImage(
        img,
        (img.naturalWidth - side) / 2,
        (img.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        SIZE,
        SIZE
      );
      frontRef.current = next;
      setFront(next);
      setReady(true);
    };
    img.onerror = () => {
      if (alive) setReady(false);
    };
    img.src = url;
    if (!ambientBackdrop) {
    return <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#0b0b0a]" />;
  }

  return () => {
      alive = false;
      img.onload = null;
      img.onerror = null;
    };
  }, [url, ambientBackdrop]);

  if (!ambientBackdrop) {
    return <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#0b0b0a]" />;
  }

  return (
    <div aria-hidden="true" className="kv-backdrop pointer-events-none absolute inset-0 overflow-hidden">
      {!ready && <Ambient url={url} opacity={0.9} />}
      <canvas ref={canvasA} width={SIZE} height={SIZE} className="kv-backdrop-layer" data-on={ready && front === 0} />
      <canvas ref={canvasB} width={SIZE} height={SIZE} className="kv-backdrop-layer" data-on={ready && front === 1} />
      <div className="kv-backdrop-veil absolute inset-0" />
    </div>
  );
}
