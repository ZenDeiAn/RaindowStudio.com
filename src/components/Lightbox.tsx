import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Link2, MapPin, X } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { largest } from '@/content/media';
import { fmtPhotoDate, photoDay } from '@/lib/gallery-meta';
import type { Photo } from '@/lib/types';

interface Props {
  photos: Photo[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  shareUrl?: (p: Photo) => string;
  /** Show the date, place and tags (gallery photos). */
  showMeta?: boolean;
  /** Clicking a tag chip (when set, tags are buttons). */
  onTag?: (tag: string) => void;
}

export function Lightbox({ photos, index, onIndex, onClose, shareUrl, showMeta, onTag }: Props) {
  const { t, lang } = useI18n();
  const p = photos[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = useCallback((d: number) => onIndex((index + d + photos.length) % photos.length), [index, onIndex, photos.length]);

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [go, onClose]);

  // preload neighbours
  useEffect(() => {
    for (const d of [1, -1]) {
      const n = photos[(index + d + photos.length) % photos.length];
      if (n) new Image().src = largest(n);
    }
  }, [index, photos]);

  if (!p) return null;
  const caption = p.caption?.[lang] ?? p.alt?.[lang] ?? '';
  const ex = p.exif;
  const exLine = ex ? [ex.camera, ex.lens, ex.focal && `${ex.focal}mm`, ex.f && `ƒ/${ex.f}`, ex.shutter, ex.iso && `ISO ${ex.iso}`].filter(Boolean).join(' · ') : '';

  return createPortal(
    <div
      className="lb"
      role="dialog"
      aria-modal="true"
      aria-label={t.gallery.photoOf(index + 1, photos.length)}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const s = touch.current;
        if (!s) return;
        const dx = e.changedTouches[0].clientX - s.x;
        const dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
        else if (dy > 90) onClose();
        touch.current = null;
      }}
    >
      <div className="lb-top">
        <span>{t.gallery.photoOf(index + 1, photos.length)}</span>
        <div className="acts">
          {shareUrl && (
            <button className="icon-btn" type="button" aria-label={t.common.copyLink} onClick={() => void navigator.clipboard?.writeText(shareUrl(p))}>
              <Link2 />
            </button>
          )}
          <button ref={closeRef} className="icon-btn" type="button" aria-label={t.common.close} onClick={onClose}>
            <X />
          </button>
        </div>
      </div>
      <div className="lb-stage" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <button className="icon-btn lb-nav prev" type="button" aria-label={t.common.prev} onClick={() => go(-1)}>
          <ChevronLeft />
        </button>
        <img
          key={p.id}
          src={largest(p)}
          srcSet={p.srcset.map((s) => `${s.src} ${s.w}w`).join(', ')}
          sizes="100vw"
          width={p.width}
          height={p.height}
          alt={caption}
          style={{ backgroundColor: p.color, backgroundImage: `url(${p.lqip})` }}
        />
        <button className="icon-btn lb-nav next" type="button" aria-label={t.common.next} onClick={() => go(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="lb-cap" aria-live="polite">
        {caption}
        {showMeta && (
          <span className="lb-meta">
            <time dateTime={photoDay(p.takenAt)}>{fmtPhotoDate(p, lang)}</time>
            {p.place && (
              <span className="lb-place">
                <MapPin aria-hidden="true" />
                <span className="sr-only">{t.gallery.place}: </span>
                {p.place}
              </span>
            )}
          </span>
        )}
        {showMeta && !!p.tags?.length && (
          <ul className="lb-tags" aria-label={t.gallery.tags}>
            {p.tags.map((tag) => (
              <li key={tag}>
                {onTag ? (
                  <button type="button" className="lb-tag" title={t.gallery.showTag(tag)} aria-label={t.gallery.showTag(tag)} onClick={() => onTag(tag)}>
                    #{tag}
                  </button>
                ) : (
                  <span className="lb-tag">#{tag}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {exLine && <span className="ex">{exLine}</span>}
      </div>
    </div>,
    document.body,
  );
}
