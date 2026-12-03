import { Link } from 'react-router-dom';
import { Instagram } from 'lucide-react';
import gallery from 'virtual:gallery-latest';
import { useI18n } from '@/app/providers';
import {
  ClockTile,
  GameTile,
  InstagramTile,
  IntroTile,
  LatestTile,
  MailTile,
  NowTile,
  PortraitTile,
  PillarTiles,
  StatsTile,
  YoutubeTile,
} from '@/components/bento';
import { GameCard } from '@/components/GameCard';
import { PostCard } from '@/components/PostCard';
import { SectionHead } from '@/components/ui';
import { WidgetCard } from '@/components/WidgetCard';
import { allPosts } from '@/content/posts';
import { imgProps } from '@/content/media';
import { usePageMeta } from '@/lib/hooks';
import { WIDGETS } from '@/widgets/meta';
import { site } from '../../content/site';

const FEATURED_TOOLS = ['focus-timer', 'golden-hour', 'palette', 'picker'];

export default function Home() {
  const { t, lang } = useI18n();
  usePageMeta(null, undefined, lang);
  const posts = allPosts.slice(0, 3);

  return (
    <>
      <section className="sec hero" aria-labelledby="hero-title">
        <div className="wrap">
          <div className="bento">
            <IntroTile />
            <PortraitTile />
            <ClockTile />
            <InstagramTile />
            <PillarTiles />
            <LatestTile />
            <YoutubeTile />
            <GameTile />
            <NowTile />
            <StatsTile />
            <MailTile />
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="blog-title">
        <div className="wrap">
          <SectionHead id="blog-title" emoji="writing-hand" kicker={t.home.latestKicker} title={t.home.latestTitle} more={{ to: '/blog', label: t.common.allPosts }} />
          <div className="posts">
            {posts.map((p, i) => (
              <PostCard key={p.slug} post={p} isNew={i === 0} />
            ))}
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="gallery-title">
        <div className="wrap">
          <SectionHead id="gallery-title" emoji="camera-with-flash" kicker={t.home.galleryKicker} title={t.home.galleryTitle} more={{ to: '/gallery', label: t.common.viewAll }} />
          <div className="strip">
            {gallery.photos.slice(0, 9).map((p, i) => (
              <Link key={p.id} to={`/gallery/${p.id}`} className={`ph reveal${i === 0 ? ' big' : ''}`} aria-label={p.alt?.[lang] ?? `${t.nav.gallery} ${i + 1}`}>
                <img {...imgProps(p, i === 0 ? '(max-width: 760px) 66vw, 600px' : '(max-width: 760px) 33vw, 300px', { target: i === 0 ? 960 : 480 })} alt="" />
              </Link>
            ))}
          </div>
          <div className="cta" style={{ marginTop: 22 }}>
            <a className="btn btn-ig" href={site.instagram.url} target="_blank" rel="noopener noreferrer">
              <Instagram /> @{site.instagram.handle}
            </a>
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="studio-title">
        <div className="wrap">
          <div className="sec-head reveal">
            <div>
              <div className="kicker">{t.home.studioKicker}</div>
              <h2 id="studio-title">
                {t.home.studioTitle[0]}
                <span className="acc">{t.home.studioTitle[1]}</span>
                {t.home.studioTitle[2]}
              </h2>
            </div>
            <Link className="studio-tag" to="/studio">
              <img src={site.studio.logo} alt="" width={28} height={28} />
              {t.home.oneStudio}
            </Link>
          </div>
          <div className="projects">
            {site.studio.games.map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
          </div>
        </div>
      </section>

      <section className="sec" aria-labelledby="tools-title">
        <div className="wrap">
          <SectionHead id="tools-title" emoji="hammer-and-wrench" kicker={t.home.toolsKicker} title={t.home.toolsTitle} more={{ to: '/widgets', label: t.common.viewAll }} />
          <div className="wgrid">
            {FEATURED_TOOLS.map((id) => {
              const w = WIDGETS.find((x) => x.id === id);
              return w ? <WidgetCard key={id} w={w} /> : null;
            })}
          </div>
        </div>
      </section>
    </>
  );
}
