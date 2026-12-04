import { Fragment, Suspense, lazy, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Columns3, Grid3x3, Instagram, MapPin, PencilLine } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { Lightbox } from '@/components/Lightbox';
import { PageHead } from '@/components/ui';
import { avatars, imgProps } from '@/content/media';
import { filterPhotos, fmtPhotoDateShort, photoSortDay, tagChips } from '@/lib/gallery-meta';
import { sortPhotos } from '@/lib/gallery-order';
import { usePageMeta } from '@/lib/hooks';
import type { MediaManifest, Photo } from '@/lib/types';
import manifest from '../../content/media/gallery.json';
import { site } from '../../content/site';

const data = manifest as MediaManifest;
// always newest first (a trip sorts by its last day)
const photos = sortPhotos(data.photos.filter((p) => !p.hidden));
const anyTags = photos.some((p) => p.tags?.length);
const yearOf = (p: Photo) => photoSortDay(p).slice(0, 4);
const years = [...new Set(photos.map(yearOf))]; // newest first, like the photos
// places by number of photos, then name
const places = [...photos.reduce((m, p) => (p.place ? m.set(p.place, (m.get(p.place) ?? 0) + 1) : m), new Map<string, number>())]
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  .map(([pl]) => pl);
type Filter = { album?: string | null; tag?: string | null; place?: string | null; year?: string | null };
const pick = (f: Filter) => filterPhotos(photos, { album: f.album, tag: f.tag }).filter((p) => (!f.place || p.place === f.place) && (!f.year || yearOf(p) === f.year));
const VIEW_KEY = 'deian:gallery-view';

// Owner-only info editor (dev server only). `import.meta.env.DEV` is a build-time constant, so in
// production this is `null` and the editor chunk is never emitted.
const GalleryMetaEditor = import.meta.env.DEV ? lazy(() => import('@/components/GalleryMetaEditor')) : null;
const META_REOPEN_KEY = 'deian:gallery-meta-saved';
type EditMode = false | 'info';

export default function Gallery() {
  const { t, lang } = useI18n();
  const { photoId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // filters live in the URL, so a filtered view can be shared: /gallery?place=Japan&year=2024&tag=night
  const tag = params.get('tag') || null;
  const place = params.get('place') || null;
  const year = params.get('year') || null;
  const [album, setAlbum] = useState<string | null>(null);
  const [view, setView] = useState<'square' | 'masonry'>(() => (localStorage.getItem(VIEW_KEY) === 'masonry' ? 'masonry' : 'square'));
  // owner-only editors (dev server only); the info editor reopens itself after its save-reload
  const [editing, setEditing] = useState<EditMode>(() => (import.meta.env.DEV && sessionStorage.getItem(META_REOPEN_KEY) ? 'info' : false));
  const barRef = useRef<HTMLDivElement>(null);
  usePageMeta(t.nav.gallery, t.gallery.subtitle, lang);

  const albums = useMemo(() => [...new Set(photos.map((p) => p.album))], []);
  const list = useMemo(() => pick({ album, tag, place, year }), [album, tag, place, year]);
  // tag chips count what the other filters leave
  const tags = useMemo(() => (anyTags ? tagChips(pick({ album, place, year }), null, tag) : []), [album, tag, place, year]);
  const filtered = !!(tag || place || year || album);
  const qs = params.toString() ? `?${params}` : '';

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
  const setFilter = (key: 'tag' | 'place' | 'year', next: string | null) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next) p.set(key, next);
        else p.delete(key);
        return p;
      },
      { replace: true, preventScrollReset: true },
    );
  const setTag = (next: string | null) => setFilter('tag', next);
  const clearAll = () => {
    setAlbum(null);
    setParams(new URLSearchParams(), { replace: true, preventScrollReset: true });
  };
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
          <Instagram /> Instagram
        </a>
      </div>

      <div className="gal-bar reveal" ref={barRef}>
        {import.meta.env.DEV && editing ? (
          <p className="gedit-hint">Set the date (or the days of a trip), place, tags and caption of each photo. Tick several photos (Shift-click for a range) to set a date, place or tag on all of them.</p>
        ) : (
          <div className="fbar" role="group" aria-label={t.gallery.filters}>
            <button className="fchip" aria-pressed={!filtered} onClick={clearAll}>
              {t.gallery.all}
              <span className="n">{photos.length}</span>
            </button>
            {albums.length > 1 &&
              albums.map((a) => (
                <button key={a} className="fchip" aria-pressed={album === a} onClick={() => setAlbum(album === a ? null : a)}>
                  {albumName(a)}
                  <span className="n">{pick({ album: a, tag, place, year }).length}</span>
                </button>
              ))}
            {years.length > 1 && <span className="fsep" aria-hidden="true" />}
            {years.length > 1 &&
              years.map((y) => (
                <button key={y} className="fchip" aria-pressed={year === y} aria-label={`${t.gallery.year} ${y}`} onClick={() => setFilter('year', year === y ? null : y)}>
                  {y}
                  <span className="n">{pick({ album, tag, place, year: y }).length}</span>
                </button>
              ))}
            {places.length > 0 && <span className="fsep" aria-hidden="true" />}
            {places.map((pl) => (
              <button key={pl} className="fchip" aria-pressed={place === pl} aria-label={`${t.gallery.place}: ${pl}`} onClick={() => setFilter('place', place === pl ? null : pl)}>
                <MapPin className="fchip-ico" aria-hidden="true" />
                {pl}
                <span className="n">{pick({ album, tag, place: pl, year }).length}</span>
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

      {import.meta.env.DEV && editing === 'info' && GalleryMetaEditor ? (
        <Suspense fallback={<p className="gedit-hint">Loading the editor…</p>}>
          <GalleryMetaEditor photos={sortPhotos(data.photos)} lang={lang} reopenKey={META_REOPEN_KEY} onDone={() => setEditing(false)} />
        </Suspense>
      ) : list.length === 0 ? (
        <p className="empty">{filtered ? t.gallery.noMatch : t.gallery.empty}</p>
      ) : (
        <div className={`pgrid${view === 'masonry' ? ' masonry' : ''}`}>
          {list.map((p, i) => {
            const date = fmtPhotoDateShort(p);
            return (
              <Fragment key={p.id}>
                <button
                  type="button"
                  className="tile-ph"
                  onClick={() => open(p.id)}
                  aria-label={[p.alt?.[lang] ?? t.gallery.photoOf(i + 1, list.length), p.place, date].filter(Boolean).join(' · ')}
                >
                  <img {...imgProps(p, view === 'square' ? '(max-width: 900px) 33vw, 400px' : '(max-width: 900px) 50vw, 400px', { eager: i < 6, target: 480 })} alt="" />
                  <span className="tile-info" aria-hidden="true">
                    {p.place && (
                      <span className="ti-place">
                        <MapPin />
                        {p.place}
                      </span>
                    )}
                    <span className="ti-date">{date}</span>
                    {!!p.tags?.length && <span className="ti-tags">{p.tags.map((x) => `#${x}`).join(' ')}</span>}
                  </span>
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
