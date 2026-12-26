import { useRef, useState, type TouchEvent } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { PrivateFileImage } from '@/components/image/PrivateFileImage';
import './photo.css';
import { feedback } from './mobile';

export type Album = { urls: string[]; index: number };
const initial = { scale: 1, x: 0, y: 0 };
function point({ touches }: TouchEvent) {
  const a = touches[0],
    b = touches[1] ?? a;
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
  };
}

export function PhotoViewer({
  album,
  previewUrl,
  alt,
  close,
}: {
  album: Album;
  /** Already loaded smaller file for the first photo, shown until the photo arrives. */
  previewUrl?: string;
  alt: string;
  close: () => void;
}) {
  const [index, setIndex] = useState(album.index);
  const [pose, setPose] = useState(initial);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const start = useRef<{ at: ReturnType<typeof point>; pose: typeof initial } | null>(null);
  const tap = useRef({ time: 0, x: 0, y: 0 });
  const zoomed = pose.scale > 1;
  const count = album.urls.length;
  const preview = index === album.index ? previewUrl : undefined;
  const transform = `translate3d(${pose.x}px,${pose.y}px,0) scale(${pose.scale})`;
  function step(direction: number) {
    if (count < 2) return;
    setIndex(i => (i + direction + count) % count);
    setPose(initial);
    setError(false);
    setLoaded(false);
    feedback('selection');
  }
  function move(e: TouchEvent) {
    e.stopPropagation();
    const origin = start.current;
    if (!origin) return;
    const now = point(e);
    const pinch = origin.at.distance > 0;
    if (!pinch && origin.pose.scale === 1) return;
    const scale = pinch
      ? Math.min(5, Math.max(1, (origin.pose.scale * now.distance) / origin.at.distance))
      : origin.pose.scale;
    const axis = (key: 'x' | 'y', length: number) => {
      const bound = (length * (scale - 1)) / 2;
      const anchor = origin.at[key] - length / 2 - origin.pose[key];
      const offset =
        origin.pose[key] + now[key] - origin.at[key] + anchor * (1 - scale / origin.pose.scale);
      return Math.max(-bound, Math.min(bound, offset));
    };
    setPose({ scale, x: axis('x', innerWidth), y: axis('y', innerHeight) });
  }
  function finish(e: TouchEvent) {
    e.stopPropagation();
    const origin = start.current;
    start.current = null;
    if (!origin || origin.at.distance || e.touches.length) return;
    const { clientX: x, clientY: y } = e.changedTouches[0];
    const dx = x - origin.at.x,
      dy = y - origin.at.y;
    if (Math.hypot(dx, dy) < 9) {
      const last = tap.current;
      if (performance.now() - last.time < 310 && Math.hypot(x - last.x, y - last.y) < 36) {
        setPose(zoomed ? initial : { scale: 2, x: innerWidth / 2 - x, y: innerHeight / 2 - y });
        tap.current.time = 0;
      } else tap.current = { time: performance.now(), x, y };
    } else if (!zoomed) {
      if (dy > 84 && dy > Math.abs(dx) * 1.3) close();
      else if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1);
    }
  }
  return (
    <DialogContent
      className="preview-photo translate-x-0 translate-y-0"
      showCloseButton={false}
      onTouchEnd={e => e.stopPropagation()}
    >
      <DialogTitle className="sr-only">{alt}</DialogTitle>
      <DialogDescription className="sr-only">
        Pinch or double tap to zoom. Swipe down to close.
      </DialogDescription>
      <div
        className="preview-photo-stage"
        onTouchStart={e => {
          e.stopPropagation();
          start.current = { at: point(e), pose };
        }}
        onTouchMove={move}
        onTouchEnd={finish}
        onTouchCancel={() => {
          start.current = null;
        }}
      >
        {preview && !loaded && (
          <PrivateFileImage src={preview} alt="" draggable={false} style={{ transform }} />
        )}
        {error ? (
          <button
            type="button"
            className={preview ? 'relative rounded-full bg-black/70 px-4 py-2' : undefined}
            onClick={() => {
              setError(false);
              setRetry(n => n + 1);
            }}
          >
            Retry photo
          </button>
        ) : (
          <PrivateFileImage
            key={index + ':' + retry}
            src={album.urls[index]}
            alt={alt}
            draggable={false}
            decoding={preview ? 'sync' : undefined}
            onLoad={() => setLoaded(true)}
            onError={() => setError(true)}
            style={{ transform }}
          />
        )}
      </div>
      <div className="preview-photo-controls">
        <button
          type="button"
          aria-label={zoomed ? 'Reset zoom' : 'Zoom in'}
          onClick={() => setPose(zoomed ? initial : { ...initial, scale: 2 })}
        >
          {zoomed ? <ZoomOut /> : <ZoomIn />}
        </button>
        {count > 1 && (
          <>
            <button type="button" aria-label="Previous photo" onClick={() => step(-1)}>
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              {index + 1} / {count}
            </span>
            <button type="button" aria-label="Next photo" onClick={() => step(1)}>
              <ChevronRight />
            </button>
          </>
        )}
        <button type="button" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
    </DialogContent>
  );
}
