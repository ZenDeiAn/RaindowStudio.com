import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Check, Eye, Languages, Link2, Share2 } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { CaseHead } from '@/components/CaseHead';
import { Lightbox } from '@/components/Lightbox';
import { findPost, loadBody, neighbours, versionFor } from '@/content/posts';
import { imgProps } from '@/content/media';
import { en } from '@/i18n/en';
import { ko } from '@/i18n/ko';
import { zh } from '@/i18n/zh';
import { fetchViews, analyticsEnabled } from '@/lib/analytics';
import { fmtDate } from '@/lib/format';
import { attachMarquee } from '@/lib/marquee';
import { usePageMeta, useReducedMotion } from '@/lib/hooks';
import type { Lang, PostBody, TocItem } from '@/lib/types';
import NotFound from './NotFound';

const LANG_NAMES: Record<Lang, string> = { ko: ko.langName, en: en.langName, zh: zh.langName };

function ReadProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = document.documentElement;
        const max = h.scrollHeight - h.clientHeight;
        if (ref.current) ref.current.style.transform = `scaleX(${max > 0 ? h.scrollTop / max : 0})`;
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return <div ref={ref} className="read-progress" style={{ transform: 'scaleX(0)' }} aria-hidden="true" />;
}

function Toc({ items, title, active }: { items: TocItem[]; title: string; active: string | null }) {
  return (
    <nav className="toc" aria-label={title}>
      <span className="lbl-mono">{`// ${title}`}</span>
      <ol>
        {items.map((it) => (
          <li key={it.id} className={it.depth === 3 ? 'd3' : undefined}>
            <a href={`#${it.id}`} className={active === it.id ? 'on' : undefined}>
              {it.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export default function Post() {
  const { slug = '' } = useParams();
  const { t, lang } = useI18n();
  const { post, redirect } = findPost(slug);
  const reduce = useReducedMotion();

  // the post follows the site language (switched in the top navigation); a missing translation falls back to the main one
  const viewLang: Lang = post ? versionFor(post, lang).lang : lang;

  const [body, setBody] = useState<PostBody | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [views, setViews] = useState<string | null>(null);
  const article = useRef<HTMLElement>(null);

  const v = post?.versions[viewLang];
  usePageMeta(v?.title ?? t.notFound.title, v?.summary);

  useEffect(() => {
    if (!post) return;
    let alive = true;
    const key = `${post.slug}:${viewLang}`;
    void loadBody(post.slug, viewLang).then((b) => {
      if (alive) {
        setBody(b);
        setLoadedKey(key);
      }
    });
    return () => {
      alive = false;
    };
  }, [post, viewLang]);

  useEffect(() => {
    if (!post || !analyticsEnabled) return;
    void fetchViews(`/blog/${post.slug}`).then(setViews);
  }, [post]);

  // scroll-spy for the table of contents
  useEffect(() => {
    const root = article.current;
    if (!root || !body?.toc.length) return;
    const heads = body.toc.map((it) => document.getElementById(it.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: '-80px 0px -70% 0px' },
    );
    heads.forEach((h) => io.observe(h));
    return () => io.disconnect();
  }, [body]);

  // horizontally scrolling galleries (phone screenshots, posters) drift in an endless loop
  useEffect(() => {
    const root = article.current;
    if (!root || !body) return;
    // React may swap the article's HTML after this runs, so (re)attach whenever its children change
    const live = new Map<HTMLElement, () => void>();
    const scan = () => {
      for (const [g, stop] of live) if (!g.isConnected) (stop(), live.delete(g));
      root.querySelectorAll<HTMLElement>('.md-gallery.shots, .md-gallery.posters').forEach((g) => {
        if (!live.has(g)) live.set(g, attachMarquee(g, reduce));
      });
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true });
    return () => {
      mo.disconnect();
      live.forEach((stop) => stop());
    };
  }, [body, reduce]);

  const { newer, older } = useMemo(() => (post ? neighbours(post.slug) : {}), [post]);

  if (redirect) return <Navigate to={`/blog/${redirect}`} replace />;
  if (!post || !v) return <NotFound />;

  const fallback = !post.langs.includes(lang);
  const url = `${location.origin}/blog/${post.slug}`;
  const ready = loadedKey === `${post.slug}:${viewLang}`;

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: v.title, text: v.summary, url });
        return;
      } catch {
        /* cancelled */
      }
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const onArticleClick = (e: React.MouseEvent) => {
    const img = (e.target as HTMLElement).closest('img.md-img') as HTMLImageElement | null;
    if (!img || img.closest('a') || !body) return;
    const i = body.images.findIndex((p) => p.id === img.dataset.photoId);
    if (i >= 0) setLightbox(i);
  };

  const title = (other: typeof newer) => (other ? versionFor(other, lang).v.title : '');
  // portfolio case study: wide hero, full-width body, no table of contents
  const isCase = post.layout === 'case';

  const metaRow = (
    <>
      <time dateTime={post.date}>{fmtDate(post.date)}</time>
      {post.updated && (
        <>
          <span className="sep">·</span>
          <span>
            {t.blog.updated} {fmtDate(post.updated)}
          </span>
        </>
      )}
      <span className="sep">·</span>
      <span>{t.common.minRead(v.readingMinutes)}</span>
      {views && (
        <>
          <span className="sep">·</span>
          <span className="views">
            <Eye /> {t.common.views(views)}
          </span>
        </>
      )}
      {post.draft && <span className="badge draft" style={{ position: 'static' }}>{t.common.draft}</span>}
    </>
  );
  const langNotice = fallback && (
    <p className="lang-notice">
      <Languages /> {t.blog.onlyIn(post.langs.map((l) => LANG_NAMES[l]).join(', '))}
    </p>
  );

  return (
    <div className={`wrap page${isCase ? ' case' : ''}`}>
      <ReadProgress />
      {isCase ? (
        <>
          <CaseHead kicker={`${t.blog.categories[post.category]} · ${post.date.slice(0, 7).replace('-', '.')}`} v={v} meta={metaRow} shotWith={t.blog.shotWith} />
          {langNotice}
        </>
      ) : (
        <header className="post-head reveal">
          <div className="kicker">
            <Link to={`/blog?cat=${post.category}`}>// {t.blog.categories[post.category]}</Link>
          </div>
          <h1>{v.title}</h1>
          <p className="summary">{v.summary}</p>
          <div className="post-meta">{metaRow}</div>
          {langNotice}
        </header>
      )}

      {post.cover && (
        <figure className="post-cover reveal">
          <img {...imgProps(post.cover, '(max-width: 1240px) 100vw, 1200px', { eager: true, target: 1600 })} alt="" className={post.cover.srcset.length === 1 ? 'pixel' : undefined} />
        </figure>
      )}

      <div className={`post-layout${body?.toc.length && !isCase ? '' : ' no-toc'}`}>
        <div>
          {body && body.toc.length > 2 && !isCase && (
            <details className="toc-inline">
              <summary>{t.blog.toc}</summary>
              <ol>
                {body.toc.map((it) => (
                  <li key={it.id} className={it.depth === 3 ? 'd3' : undefined}>
                    <a href={`#${it.id}`}>{it.text}</a>
                  </li>
                ))}
              </ol>
            </details>
          )}
          <article
            ref={article}
            className={isCase ? 'prose case-body' : 'prose'}
            lang={viewLang}
            aria-busy={!ready}
            style={{ opacity: ready ? 1 : 0.4, transition: reduce ? undefined : 'opacity .25s' }}
            onClick={onArticleClick}
            dangerouslySetInnerHTML={{ __html: body?.html ?? '' }}
          />
          <div className="post-foot">
            <div className="post-tags">
              {post.tags.map((tag) => (
                <Link key={tag} className="tag m" to={`/blog?tag=${encodeURIComponent(tag)}`}>
                  #{tag}
                </Link>
              ))}
            </div>
            <div className="w-row">
              <button className="btn btn-sm btn-line" type="button" onClick={() => void share()}>
                {copied ? <Check /> : 'share' in navigator ? <Share2 /> : <Link2 />} {copied ? t.common.copied : t.common.share}
              </button>
            </div>
          </div>
          {(newer || older) && (
            <nav className="post-nav" aria-label="Posts">
              {older && (
                <Link className="gcard prev" to={`/blog/${older.slug}`}>
                  <small>{t.blog.prevPost}</small>
                  <b>{title(older)}</b>
                </Link>
              )}
              {newer && (
                <Link className="gcard next" to={`/blog/${newer.slug}`}>
                  <small>{t.blog.nextPost}</small>
                  <b>{title(newer)}</b>
                </Link>
              )}
            </nav>
          )}
        </div>
        {body && body.toc.length > 0 && !isCase && (
          <aside className="toc-aside">
            <Toc items={body.toc} title={t.blog.toc} active={active} />
          </aside>
        )}
      </div>

      {lightbox !== null && body && (
        <Lightbox photos={body.images} index={lightbox} onIndex={setLightbox} onClose={() => setLightbox(null)} />
      )}
    </div>
  );
}
