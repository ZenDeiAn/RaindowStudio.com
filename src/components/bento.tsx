// Home page bento tiles (Neon + Bento, Preview 5) wired to real content.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BookOpen, Instagram, Play } from 'lucide-react';
import gallery from 'virtual:gallery-latest';
import { useI18n } from '@/app/providers';
import { allPosts, versionFor } from '@/content/posts';
import { avatars, imgProps } from '@/content/media';
import { fmtDate, fmtRelative } from '@/lib/format';
import { useNow, useReducedMotion, zonedParts } from '@/lib/hooks';
import type { YoutubeFeed } from '@/lib/types';
import { WIDGETS } from '@/widgets/meta';
import { CATEGORY_EMOJI, Emoji, type EmojiId } from './Emoji';
import { Socials } from './Footer';
import { site } from '../../content/site';
import youtubeFeed from '../../content/generated/youtube.json';

const feed = youtubeFeed as YoutubeFeed;

function useRotate(n: number, ms: number) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (n < 2 || reduce) return;
    const id = window.setInterval(() => !document.hidden && setI((x) => (x + 1) % n), ms);
    return () => window.clearInterval(id);
  }, [n, ms, reduce]);
  return [i, setI] as const;
}

/** Types each pillar's phrase, holds, deletes, moves on — one role at a time, all four equal. */
function Roles() {
  const { t, lang } = useI18n();
  const reduce = useReducedMotion();
  const pillars = site.pillars;
  const [k, setK] = useState(0);
  const [shown, setShown] = useState('');
  useEffect(() => {
    if (reduce) return;
    let idx = 0;
    let i = 0;
    let dir = 1;
    let id: number;
    setK(0);
    setShown('');
    const step = () => {
      const text = pillars[idx].hero[lang];
      if (document.hidden) {
        id = window.setTimeout(step, 500);
        return;
      }
      i += dir;
      setShown(text.slice(0, i));
      if (dir === 1 && i >= text.length) {
        dir = -1;
        id = window.setTimeout(step, 1900);
      } else if (dir === -1 && i <= 0) {
        dir = 1;
        idx = (idx + 1) % pillars.length;
        setK(idx);
        id = window.setTimeout(step, 260);
      } else id = window.setTimeout(step, dir === 1 ? 45 + Math.random() * 45 : 22);
    };
    id = window.setTimeout(step, 700);
    return () => window.clearTimeout(id);
  }, [lang, reduce, pillars]);

  if (reduce)
    return (
      <p className="tagline mono roles-static">
        {pillars.map((p) => (
          <span key={p.id} style={{ color: p.color }}>
            <Emoji id={p.emoji as EmojiId} size={20} play="none" /> {p.title[lang]}
          </span>
        ))}
      </p>
    );
  const p = pillars[k];
  return (
    <p className="tagline mono roles">
      <span className="sr-only">{pillars.map((x) => x.title[lang]).join(' · ')}</span>
      <span className="role" aria-hidden="true" style={{ color: p.color }}>
        <Emoji key={p.id} id={p.emoji as EmojiId} size={28} play="loop" />
        <span className="typed">
          {t.home.rolePrefix}
          {shown}
        </span>
      </span>
    </p>
  );
}

export function IntroTile() {
  const { t, lang } = useI18n();
  return (
    <article className="gcard tile t-intro reveal">
      <div className="t-intro-top">
        <span className="handle">
          <span className="dot" aria-hidden="true" />
          @{site.instagram.handle}
        </span>
        <Socials />
      </div>
      <h1 id="hero-title">
        <span className="hi">
          {site.hello[lang]} <Emoji id="waving-hand" size={30} play="view" />
        </span>
        <span className="name">{site.name[lang]}</span>
        <span className="alt-names">{site.altNames[lang]}</span>
      </h1>
      <Roles />
      <p className="intro">{site.intro[lang]}</p>
      <div className="cta">
        <Link className="btn btn-primary" to="/blog">
          <BookOpen /> {t.home.readBlog}
        </Link>
        <a className="btn btn-ghost" href={site.instagram.url} target="_blank" rel="noopener noreferrer">
          <Instagram /> {t.home.followIg}
        </a>
      </div>
    </article>
  );
}

export function PortraitTile() {
  const [i, setI] = useRotate(avatars.length, 6000);
  if (!avatars.length) return null;
  return (
    <figure className="t-port reveal" onClick={() => setI((i + 1) % avatars.length)} style={{ margin: 0 }}>
      <div className="frame">
        <div className="frame-in">
          {avatars.map((a, k) => (
            <img key={a.id} {...imgProps(a, '(max-width: 640px) 50vw, (max-width: 1080px) 45vw, 300px', { eager: k === 0, target: 512 })} alt={k === 0 ? `${site.brand}` : ''} className={k === i ? 'on' : undefined} />
          ))}
          <span className="port-dots" aria-hidden="true">
            {avatars.map((a, k) => (
              <i key={a.id} className={k === i ? 'on' : undefined} />
            ))}
          </span>
        </div>
      </div>
      <button type="button" className="sr-only" onClick={() => setI((i + 1) % avatars.length)}>
        Next portrait
      </button>
    </figure>
  );
}

export function ClockTile() {
  const { t } = useI18n();
  const now = useNow(1000);
  const { h, m, s } = zonedParts(now);
  const last = useRef<number[]>([]);
  const angle = (k: number, deg: number) => {
    const prev = last.current[k];
    if (prev !== undefined) while (deg < prev - 180) deg += 360;
    last.current[k] = deg;
    return deg;
  };
  const p = (x: number) => String(x).padStart(2, '0');
  const hh = angle(0, (h % 12) * 30 + m * 0.5);
  const mh = angle(1, m * 6);
  const sh = angle(2, s * 6);
  return (
    <article className="gcard tile t-clock reveal" aria-label="Seoul time">
      <span className="lbl">
        {t.home.localTime}
      </span>
      <div className="clock-row">
        <div className="clock-txt">
          <div className="time">
            {p(h)}:{p(m)}
            <small>:{p(s)}</small>
          </div>
          <div className="doing">{t.home.doing(h)}</div>
        </div>
        <svg className="dial" viewBox="0 0 64 64" aria-hidden="true">
          <circle className="face" cx="32" cy="32" r="30" />
          <path className="ticks" d="M32 6v4M32 54v4M6 32h4M54 32h4" />
          <line className="hand hh" x1="32" y1="32" x2="32" y2="18" style={{ transform: `rotate(${hh}deg)` }} />
          <line className="hand mh" x1="32" y1="32" x2="32" y2="11" style={{ transform: `rotate(${mh}deg)` }} />
          <line className="hand sh" x1="32" y1="36" x2="32" y2="9" style={{ transform: `rotate(${sh}deg)` }} />
          <circle className="hub" cx="32" cy="32" r="3" />
        </svg>
      </div>
    </article>
  );
}

export function InstagramTile() {
  const { t } = useI18n();
  const pics = gallery.photos.slice(0, 3);
  const [i] = useRotate(pics.length, 3600);
  return (
    <a className="gcard tile t-ig reveal" href={site.instagram.url} target="_blank" rel="noopener noreferrer" aria-label={`Instagram @${site.instagram.handle}`}>
      {pics.map((p, k) => (
        <img key={p.id} className={`fade${k === i ? ' on' : ''}`} {...imgProps(p, '(max-width: 640px) 50vw, 300px', { target: 480 })} alt="" />
      ))}
      <span className="shade" aria-hidden="true" />
      <span className="ig-in">
        <span className="ig-row">
          <span className="ig-badge">
            <Instagram />
          </span>
          <span className="lbl">
            {t.home.instagram}
          </span>
          <Emoji id="camera-with-flash" size={22} className="lbl-emo" />
        </span>
        <span>
          <span className="handle">@{site.instagram.handle}</span>
          <span className="sub">
            {t.home.photoDiary}
            <span className="sep"> · </span>
            <span className="cnt">{t.common.photos(gallery.total)}</span>
          </span>
        </span>
      </span>
    </a>
  );
}

export function LatestTile() {
  const { t, lang } = useI18n();
  const post = allPosts[0];
  if (!post) return <div className="gcard tile t-latest" />;
  const { v } = versionFor(post, lang);
  return (
    <Link className="gcard tile t-latest reveal" to={`/blog/${post.slug}`}>
      <div className={`lt-pic${post.cover ? '' : ' noimg'}`}>
        <span className="badge">{t.common.newBadge}</span>
        {post.cover ? <img {...imgProps(post.cover, '(max-width: 640px) 100vw, 400px', { target: 640 })} alt="" /> : <Emoji id={CATEGORY_EMOJI[post.category]} size={80} className="cover-emo" />}
      </div>
      <div className="lt-txt">
        <span className="lbl">
          <Emoji id="writing-hand" size={18} /> {t.home.latestPost}
        </span>
        <h3>{v.title}</h3>
        <div className="meta">
          <time dateTime={post.date}>{fmtDate(post.date)}</time>
          <span aria-hidden="true">·</span>
          <span className="tag">{t.blog.categories[post.category]}</span>
        </div>
        <span className="read">
          {t.common.readPost} <ArrowRight />
        </span>
      </div>
    </Link>
  );
}

export function YoutubeTile() {
  const { t, lang } = useI18n();
  const v = feed.videos[0];
  const href = v ? `https://www.youtube.com/watch?v=${v.id}` : site.youtube.url;
  return (
    <a className="gcard tile t-yt reveal" href={href} target="_blank" rel="noopener noreferrer">
      <div className={`yt-pic${v ? '' : ' yt-empty'}`}>
        {v && <img src={v.thumbnail} width={480} height={360} alt="" loading="lazy" decoding="async" />}
        <span className="yt-play" aria-hidden="true">
          <Play />
        </span>
      </div>
      <div className="yt-txt">
        <span className="lbl">
          <Emoji id="dragon" size={18} /> {t.home.youtube} · {site.youtube.name.toLowerCase()}
        </span>
        <h3>{v ? v.title : site.youtube.blurb[lang]}</h3>
        <div className="meta">
          <span className="yt-ch">
            <i>
              <Play />
            </i>
            {site.youtube.handle}
          </span>
          {v && (
            <>
              <span aria-hidden="true">·</span>
              <span>{fmtRelative(v.published, lang)}</span>
            </>
          )}
        </div>
        <span className="read">
          {v ? t.home.watchLatest : t.home.subscribe} <ArrowUpRight />
        </span>
      </div>
    </a>
  );
}

export function GameTile() {
  const { t } = useI18n();
  const game = site.studio.games.find((g) => g.status === 'live') ?? site.studio.games[0];
  return (
    <a className="gcard tile t-game reveal" href={game.playUrl ?? '/studio'} target={game.playUrl ? '_blank' : undefined} rel="noopener noreferrer" aria-label={`${t.home.playMyGame}: ${game.name}`}>
      <span className="lbl">
        <Emoji id="video-game" size={18} /> {t.home.playMyGame}
      </span>
      <div className="game-body">
        <div>
          <h3>{game.name}</h3>
          <span className="gp">
            <Play /> Google Play
          </span>
        </div>
        <svg className="arena" viewBox="0 0 128 128" aria-hidden="true">
          <circle className="track" cx="64" cy="64" r="58" />
          <g className="ring">
            <circle cx="64" cy="64" r="48" />
          </g>
          <circle className="ball" cx="64" cy="64" r="9" />
        </svg>
      </div>
    </a>
  );
}

export function NowTile() {
  const { t, lang } = useI18n();
  const [i] = useRotate(site.now.length, 2800);
  return (
    <article className="gcard tile t-now reveal" aria-labelledby="now-lbl">
      <div className="now-head">
        <span className="lbl" id="now-lbl">
          {t.home.currently}
        </span>
        <span className="eq" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
      <ul className="sr-only">
        {site.now.map((n, k) => (
          <li key={k}>
            {n.label[lang]}: {n.value[lang]}
          </li>
        ))}
      </ul>
      <div className="now-list" aria-hidden="true">
        {site.now.map((n, k) => (
          <div key={k} className={`now-item${k === i ? ' on' : ''}`}>
            <small>{n.label[lang]}</small>
            <span>
              <Emoji id={n.emoji as EmojiId} size={22} play={k === i ? 'view' : 'none'} /> {n.value[lang]}
            </span>
          </div>
        ))}
      </div>
    </article>
  );
}

function Counter({ to }: { to: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const [n, setN] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce || !ref.current) {
      setN(to);
      return;
    }
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / 1400);
          setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
          if (k < 1) raf = requestAnimationFrame(step);
        };
        step();
        window.setTimeout(() => setN(to), 1700);
      },
      { threshold: 0.3 },
    );
    io.observe(ref.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, reduce]);
  return <b ref={ref}>{n}</b>;
}

export function StatsTile() {
  const { t } = useI18n();
  const stats = [
    { n: site.studio.games.filter((g) => g.status === 'live').length, label: t.home.statGames },
    { n: allPosts.filter((p) => !p.draft).length, label: t.home.statPosts },
    { n: gallery.total, label: t.home.statPhotos },
    { n: WIDGETS.length, label: t.home.statTools },
  ];
  return (
    <article className="gcard tile t-stats reveal" aria-label={t.home.numbers}>
      <span className="lbl">
        <Emoji id="hundred-points" size={18} /> {t.home.numbers}
      </span>
      {stats.map((s) => (
        <div className="stat" key={s.label}>
          <Counter to={s.n} />
          <span>{s.label}</span>
        </div>
      ))}
    </article>
  );
}

/** Four equal tiles — game, photo, story, AI. Same size, same weight. */
export function PillarTiles() {
  const { lang } = useI18n();
  return (
    <>
      {site.pillars.map((p, k) => {
        const inner = (
          <>
            <Emoji id={p.emoji as EmojiId} size={48} className="pl-emo" />
            <h3>{p.title[lang]}</h3>
            <p>{p.blurb[lang]}</p>
            <span className="pl-tags">
              {p.tags.slice(0, 3).map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </span>
            <span className="read">
              {p.cta[lang]} {p.href.startsWith('http') ? <ArrowUpRight /> : <ArrowRight />}
            </span>
          </>
        );
        const props = { className: `gcard tile t-pillar reveal p${k + 1}`, style: { '--c': p.color } as CSSProperties };
        return p.href.startsWith('http') ? (
          <a key={p.id} {...props} href={p.href} target="_blank" rel="noopener noreferrer">
            {inner}
          </a>
        ) : (
          <Link key={p.id} {...props} to={p.href}>
            {inner}
          </Link>
        );
      })}
    </>
  );
}

export function MailTile() {
  const { t } = useI18n();
  return (
    <a className="gcard tile t-mail reveal" href={`mailto:${site.email}`}>
      <span className="t-arrow" aria-hidden="true">
        <ArrowUpRight />
      </span>
      <span className="lbl">
        <Emoji id="love-letter" size={18} /> {t.home.sayHello}
      </span>
      <div>
        <h3>{t.home.sayHelloTitle}</h3>
        <span className="addr">{site.email}</span>
      </div>
    </a>
  );
}
