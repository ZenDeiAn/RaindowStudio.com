import { Fragment, Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, ChevronLeft, ChevronRight, Columns3, GripVertical, Grid3x3, Instagram, PencilLine } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { Lightbox } from '@/components/Lightbox';
import { PageHead } from '@/components/ui';
import { avatars, imgProps } from '@/content/media';
import { fmtMonth } from '@/lib/format';
import { filterPhotos, tagChips } from '@/lib/gallery-meta';
import { byDateDesc, hasCustomOrder, orderPhotos } from '@/lib/gallery-order';
import { usePageMeta } from '@/lib/hooks';
import type { Lang, MediaManifest, Photo } from '@/lib/types';
import manifest from '../../content/media/gallery.json';
import { site } from '../../content/site';

const data = manifest as MediaManifest;
const photos = orderPhotos(
  data.photos.filter((p) => !p.hidden),
  data.order,
);
// month headers only make sense in date order
const customOrder = hasCustomOrder(data.order);
const anyTags = photos.some((p) => p.tags?.length);
const VIEW_KEY = 'deian:gallery-view';

// Owner-only info editor (dev server only). `import.meta.env.DEV` is a build-time constant, so in
// production this is `null` and the editor chunk is never emitted.
const GalleryMetaEditor = import.meta.env.DEV ? lazy(() => import('@/components/GalleryMetaEditor')) : null;
const META_REOPEN_KEY = 'deian:gallery-meta-saved';
type EditMode = false | 'order' | 'info';

export default function Gallery() {
  const { t, lang } = useI18n();
  const { photoId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tag = params.get('tag') || null; // shareable: /gallery?tag=Tokyo
  const [album, setAlbum] = useState<string | null>(null);
  const [view, setView] = useState<'square' | 'masonry'>(() => (localStorage.getItem(VIEW_KEY) === 'masonry' ? 'masonry' : 'square'));
  // owner-only editors (dev server only); the info editor reopens itself after its save-reload
  const [editing, setEditing] = useState<EditMode>(() => (import.meta.env.DEV && sessionStorage.getItem(META_REOPEN_KEY) ? 'info' : false));
  const barRef = useRef<HTMLDivElement>(null);
  usePageMeta(t.nav.gallery, t.gallery.subtitle, lang);

  // album chips keep date order even when the photos are hand-ordered
  const albums = useMemo(() => [...new Set([...photos].sort(byDateDesc).map((p) => p.album))], []);
  const list = useMemo(() => filterPhotos(photos, { album, tag }), [album, tag]);
  const tags = useMemo(() => (anyTags ? tagChips(photos, album, tag) : []), [album, tag]);
  const qs = tag ? `?${new URLSearchParams({ tag })}` : '';
  const months = useMemo(() => new Set(list.map((p) => p.takenAt.slice(0, 7))).size, [list]);

  const openIndex = photoId ? list.findIndex((p) => p.id === photoId) : -1;
  // deep link to a photo hidden by the album filter → show it from the full list
  const lbList = photoId && openIndex < 0 ? photos : list;
  const lbIndex = photoId ? lbList.findIndex((p) => p.id === photoId) : -1;

  const setViewSaved = (v: 'square' | 'masonry') => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };
  const albumName = (a: string) => t.gallery.albumNames[a] ?? a.replace(/-/g, ' ');
  const open = (id: string) => navigate(`/gallery/${id}${qs}`, { preventScrollReset: true });
  const setTag = (next: string | null) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next) p.set('tag', next);
        else p.delete('tag');
        return p;
      },
      { replace: true, preventScrollReset: true },
    );
  // tag chip in the lightbox: close it, filter the grid, bring the filter bar into view
  const showTag = (next: string, from: Photo) => {
    if (album && from.album !== album) setAlbum(null);
    navigate(`/gallery?${new URLSearchParams({ tag: next })}`, { preventScrollReset: true });
    requestAnimationFrame(() => {
      const bar = barRef.current;
      if (!bar) return;
      bar.querySelector<HTMLButtonElement>('[data-tag][aria-pressed="true"]')?.focus({ preventScroll: true });
      const top = bar.getBoundingClientRect().top;
      if (top < 80 || top > window.innerHeight - 80) window.scrollTo({ top: Math.max(0, top + window.scrollY - 96) });
    });
  };

  const viewToggle = (
    <div className="seg" role="group">
      <button aria-pressed={view === 'square'} aria-label={t.gallery.viewSquare} title={t.gallery.viewSquare} onClick={() => setViewSaved('square')}>
        <Grid3x3 />
      </button>
      <button aria-pressed={view === 'masonry'} aria-label={t.gallery.viewOriginal} title={t.gallery.viewOriginal} onClick={() => setViewSaved('masonry')}>
        <Columns3 />
      </button>
    </div>
  );

  let lastMonth = '';
  return (
    <div className="wrap page">
      <PageHead kicker={t.gallery.kicker} title={t.gallery.title} emoji="camera-with-flash">
        <p>{t.gallery.subtitle}</p>
      </PageHead>

      <div className="gcard ig reveal">
        <div className="ig-ava">{avatars[0] && <img {...imgProps(avatars[0], '92px', { target: 256 })} alt="" />}</div>
        <div>
          <div className="ig-top">
            <span className="ig-handle">@{site.instagram.handle}</span>
            <span className="ig-name">
              {site.name[lang]} · {site.altNames[lang]}
            </span>
          </div>
          <p className="ig-bio">{site.instagram.bio[lang]}</p>
          <div className="ig-stats">
            <span>
              <b>{photos.length}</b>
              {t.gallery.posts}
            </span>
            <span>
              <b>{albums.length}</b>
              {t.gallery.albums}
            </span>
          </div>
        </div>
        <a className="btn btn-ig" href={site.instagram.url} target="_blank" rel="noopener noreferrer">
          <Instagram /> {t.gallery.follow}
        </a>
      </div>

      <div className="gal-bar reveal" ref={barRef}>
        {import.meta.env.DEV && editing ? (
          <p className="gedit-hint">
            {editing === 'order'
              ? 'Drag photos (or focus one and use the arrow keys) to set the order. All albums are shown.'
              : 'Set the date, place, tags and caption of each photo. Tick several photos (Shift-click for a range) to set a place or tag on all of them.'}
          </p>
        ) : (
          <div className="fbar" role="group" aria-label={t.gallery.albums}>
            <button className="fchip" aria-pressed={!album} onClick={() => setAlbum(null)}>
              {t.gallery.all}
              <span className="n">{photos.length}</span>
            </button>
            {albums.length > 1 &&
              albums.map((a) => (
                <button key={a} className="fchip" aria-pressed={album === a} onClick={() => setAlbum(a)}>
                  {albumName(a)}
                  <span className="n">{filterPhotos(photos, { album: a, tag }).length}</span>
                </button>
              ))}
          </div>
        )}
        {import.meta.env.DEV ? (
          <div className="gedit-tools">
            {!editing && viewToggle}
            {!editing && (
              <button type="button" className="gedit-btn" onClick={() => setEditing('info')} title="Owner tool (dev server only)">
                <PencilLine /> Edit info
              </button>
            )}
            <OrderEditToggle editing={!!editing} onToggle={() => setEditing((e) => (e ? false : 'order'))} />
          </div>
        ) : (
          viewToggle
        )}
        {!editing && tags.length > 0 && (
          <div className="fbar gal-tags" role="group" aria-label={t.gallery.tags}>
            {tags.map((c) => (
              <button key={c.tag} type="button" className="fchip" data-tag={c.tag} aria-pressed={tag === c.tag} onClick={() => setTag(tag === c.tag ? null : c.tag)}>
                #{c.tag}
                <span className="n">{c.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {import.meta.env.DEV && editing === 'order' ? (
        <OrderEditor photos={photos} custom={customOrder} lang={lang} onDone={() => setEditing(false)} />
      ) : import.meta.env.DEV && editing === 'info' && GalleryMetaEditor ? (
        <Suspense fallback={<p className="gedit-hint">Loading the editor…</p>}>
          <GalleryMetaEditor photos={orderPhotos(data.photos, data.order)} lang={lang} reopenKey={META_REOPEN_KEY} onDone={() => setEditing(false)} />
        </Suspense>
      ) : list.length === 0 ? (
        <p className="empty">{tag || album ? t.gallery.noMatch : t.gallery.empty}</p>
      ) : (
        <div className={`pgrid${view === 'masonry' ? ' masonry' : ''}`}>
          {list.map((p, i) => {
            const month = p.takenAt.slice(0, 7);
            const head = !customOrder && view === 'square' && months > 1 && month !== lastMonth;
            lastMonth = month;
            return (
              <Fragment key={p.id}>
                {head && <div className="month-head">{fmtMonth(p.takenAt, lang)}</div>}
                <button type="button" className="tile-ph" onClick={() => open(p.id)} aria-label={p.alt?.[lang] ?? t.gallery.photoOf(i + 1, list.length)}>
                  <img {...imgProps(p, view === 'square' ? '(max-width: 900px) 33vw, 400px' : '(max-width: 900px) 50vw, 400px', { eager: i < 6, target: 480 })} alt="" />
                </button>
              </Fragment>
            );
          })}
        </div>
      )}

      {!editing && lbIndex >= 0 && (
        <Lightbox
          photos={lbList}
          index={lbIndex}
          onIndex={(i) => navigate(`/gallery/${lbList[i].id}${qs}`, { replace: true, preventScrollReset: true })}
          onClose={() => navigate(`/gallery${qs}`, { preventScrollReset: true })}
          shareUrl={(p) => `${location.origin}/gallery/${p.id}`}
          showMeta
          onTag={(next) => showTag(next, lbList[lbIndex])}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Owner-only order editor. Only rendered behind `import.meta.env.DEV`, so it is dropped from the
// production bundle. Saving POSTs to the dev-server middleware in vite-plugins/content.ts, which
// writes `order` into content/media/gallery.json (commit that file to publish the new order).

const ORDER_ENDPOINT = '/__deian/gallery-order';
const ORDER_FLASH_KEY = 'deian:gallery-order-saved';

function OrderEditToggle({ editing, onToggle }: { editing: boolean; onToggle: () => void }) {
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    // message left by a successful save just before the dev server reloaded the page
    const v = sessionStorage.getItem(ORDER_FLASH_KEY);
    if (!v) return;
    sessionStorage.removeItem(ORDER_FLASH_KEY);
    setFlash(v === 'date' ? 'Order reset to newest first.' : 'Custom order saved.');
    const id = window.setTimeout(() => setFlash(null), 5000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <>
      {flash && !editing && (
        <span className="gedit-status is-ok" role="status">
          {flash}
        </span>
      )}
      {!editing && (
        <button type="button" className="gedit-btn" onClick={onToggle} title="Owner tool (dev server only)">
          <ArrowDownUp /> Edit order
        </button>
      )}
    </>
  );
}

type SaveStatus = { kind: 'idle' | 'saving' | 'saved' | 'error'; msg?: string };

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Move `id` to index `to` (clamped); returns `cur` itself when nothing changes. */
function moveId(cur: string[], id: string, to: number): string[] {
  const from = cur.indexOf(id);
  const t = Math.max(0, Math.min(cur.length - 1, to));
  if (from < 0 || t === from) return cur;
  const next = cur.slice();
  next.splice(from, 1);
  next.splice(t, 0, id);
  return next;
}

function OrderEditor({ photos, custom, lang, onDone }: { photos: Photo[]; custom: boolean; lang: Lang; onDone: () => void }) {
  const initial = useMemo(() => photos.map((p) => p.id), [photos]);
  const dateOrder = useMemo(() => orderPhotos(photos).map((p) => p.id), [photos]);
  const byId = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const [ids, setIds] = useState(initial);
  const [dragId, setDragId] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>({ kind: 'idle' });
  const [announce, setAnnounce] = useState('');
  const tiles = useRef(new Map<string, HTMLLIElement>());
  const refocus = useRef<string | null>(null);
  const drag = useRef<{ id: string; pointerId: number; x: number; y: number; active: boolean } | null>(null);

  const idsNow = useRef(ids);
  idsNow.current = ids;
  const same = sameIds;
  const isDateOrder = same(ids, dateOrder);
  const canSave = status.kind !== 'saving' && status.kind !== 'saved' && (!same(ids, initial) || (custom && isDateOrder));

  const update = (next: string[]) => {
    setIds(next);
    if (status.kind !== 'saving') setStatus({ kind: 'idle' });
  };

  const moveBy = (id: string, to: number) => {
    const next = moveId(ids, id, to);
    if (next === ids) return;
    refocus.current = id;
    update(next);
    setAnnounce(`Moved to position ${next.indexOf(id) + 1} of ${next.length}`);
  };

  // keep keyboard focus on the photo that was just moved (React re-inserts its DOM node)
  useLayoutEffect(() => {
    if (!refocus.current) return;
    tiles.current.get(refocus.current)?.focus({ preventScroll: false });
    refocus.current = null;
  }, [ids]);

  // Pointer-based drag & drop (mouse, touch, pen). Listeners live on window so the drag survives
  // the dragged tile being moved around in the DOM.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
        d.active = true;
        setDragId(d.id);
      }
      e.preventDefault();
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-photo-id]')?.dataset.photoId;
      if (over && over !== d.id) {
        setIds((cur) => moveId(cur, d.id, cur.indexOf(over)));
        setStatus((s) => (s.kind === 'saving' ? s : { kind: 'idle' }));
      }
      // auto-scroll near the top/bottom edge of the viewport
      const edge = 70;
      if (e.clientY < edge) window.scrollBy(0, -14);
      else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 14);
    };
    const onEnd = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.pointerId) return;
      drag.current = null;
      if (d.active) {
        setDragId(null);
        const cur = idsNow.current;
        setAnnounce(`Dropped at position ${cur.indexOf(d.id) + 1} of ${cur.length}`);
      }
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, []);

  const onPointerDown = (e: ReactPointerEvent<HTMLLIElement>, id: string) => {
    if (e.button !== 0 || status.kind === 'saving') return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return; // the ←/→ buttons
    // touch / pen: only from the grip, so the page can still be scrolled by swiping over photos
    if (e.pointerType !== 'mouse' && !target.closest('.gedit-grip')) return;
    drag.current = { id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, active: false };
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLLIElement>, id: string, i: number) => {
    if (e.target !== e.currentTarget) return;
    const to = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0, End: ids.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    moveBy(id, to);
  };

  const save = async () => {
    setStatus({ kind: 'saving' });
    // date order is the default: store no `order` at all, so new uploads keep sorting by date
    const order = isDateOrder ? [] : ids;
    try {
      const res = await fetch(ORDER_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order }) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) throw new Error(body.error || `HTTP ${res.status}`);
      try {
        sessionStorage.setItem(ORDER_FLASH_KEY, order.length ? 'custom' : 'date');
      } catch {
        /* ignore */
      }
      setStatus({ kind: 'saved' });
      // The dev server reloads the page when gallery.json changes; reload ourselves if it does not.
      window.setTimeout(() => location.reload(), 2500);
    } catch (err) {
      setStatus({ kind: 'error', msg: err instanceof Error ? err.message : String(err) });
    }
  };

  const statusText =
    status.kind === 'saving'
      ? 'Saving…'
      : status.kind === 'saved'
        ? 'Saved — reloading…'
        : status.kind === 'error'
          ? `Save failed: ${status.msg ?? 'unknown error'}`
          : same(ids, initial)
            ? isDateOrder
              ? 'Newest first (date order)'
              : 'Custom order'
            : 'Unsaved changes';

  return (
    <section className="gedit" aria-label="Edit gallery order">
      <div className="gedit-bar">
        <div className="gedit-actions">
          <button type="button" className="gedit-btn" onClick={() => update([...ids].reverse())} disabled={status.kind === 'saving'}>
            Reverse all
          </button>
          <button type="button" className="gedit-btn" onClick={() => update(dateOrder)} disabled={status.kind === 'saving' || isDateOrder}>
            Newest first
          </button>
        </div>
        <span className={`gedit-status${status.kind === 'error' ? ' is-err' : status.kind === 'saved' ? ' is-ok' : ''}`} role="status">
          {statusText}
        </span>
        <div className="gedit-actions">
          <button type="button" className="gedit-btn" onClick={onDone} disabled={status.kind === 'saving'}>
            Cancel
          </button>
          <button type="button" className="gedit-btn is-primary" onClick={save} disabled={!canSave}>
            Save
          </button>
        </div>
      </div>

      <ol className={`gedit-grid${dragId ? ' is-dragging' : ''}`}>
        {ids.map((id, i) => {
          const p = byId.get(id);
          if (!p) return null;
          const label = p.alt?.[lang] || p.caption?.[lang] || p.source;
          return (
            <li
              key={id}
              ref={(el) => {
                if (el) tiles.current.set(id, el);
                else tiles.current.delete(id);
              }}
              data-photo-id={id}
              className={`gedit-tile${dragId === id ? ' is-drag' : ''}`}
              tabIndex={0}
              aria-label={`${i + 1} of ${ids.length}: ${label}. Arrow keys move it, Home and End move it to the start or end.`}
              onPointerDown={(e) => onPointerDown(e, id)}
              onKeyDown={(e) => onKeyDown(e, id, i)}
              onDragStart={(e) => e.preventDefault()}
            >
              <img {...imgProps(p, '160px', { target: 240 })} alt="" draggable={false} />
              <span className="gedit-num">{i + 1}</span>
              <span className="gedit-grip" aria-hidden="true">
                <GripVertical />
              </span>
              <span className="gedit-move">
                <button type="button" tabIndex={-1} aria-label="Move earlier" disabled={i === 0} onClick={() => moveBy(id, i - 1)}>
                  <ChevronLeft />
                </button>
                <button type="button" tabIndex={-1} aria-label="Move later" disabled={i === ids.length - 1} onClick={() => moveBy(id, i + 1)}>
                  <ChevronRight />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </section>
  );
}
