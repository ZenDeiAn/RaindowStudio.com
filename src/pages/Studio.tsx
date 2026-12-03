import { ArrowUpRight, Play } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { Emoji } from '@/components/Emoji';
import { GameCard } from '@/components/GameCard';
import { PageHead } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { usePageMeta } from '@/lib/hooks';
import type { YoutubeFeed } from '@/lib/types';
import { site } from '../../content/site';
import youtubeFeed from '../../content/generated/youtube.json';

const feed = youtubeFeed as YoutubeFeed;
const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export default function Studio() {
  const { t, lang } = useI18n();
  usePageMeta(site.studio.name, t.studio.subtitle, lang);
  const yt = site.youtube;
  const latest = feed.videos[0];

  return (
    <div className="wrap page">
      <PageHead kicker={t.studio.kicker} title={t.studio.title} emoji="alien-monster">
        <p>{t.studio.subtitle}</p>
        <div className="studio-tag" style={{ marginTop: 22 }}>
          <img src={site.studio.logo} alt="" width={28} height={28} />
          {t.home.oneStudio}
        </div>
      </PageHead>

      <section className="studio-sec" aria-labelledby="studio-games">
        <h2 id="studio-games" className="studio-h2">
          <Emoji id="video-game" size={30} /> {t.studio.games}
        </h2>
        <div className="projects">
          {site.studio.games.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      </section>

      <section className="studio-sec" id="video" aria-labelledby="studio-video">
        <h2 id="studio-video" className="studio-h2">
          <Emoji id="clapper-board" size={30} /> {t.studio.video}
        </h2>
        <div className="projects">
          <article className="gcard proj reveal">
            <a className={`cover${latest ? '' : ' noimg'}`} href={latest ? watch(latest.id) : yt.url} target="_blank" rel="noopener noreferrer" aria-label={latest ? latest.title : yt.name}>
              {latest ? <img src={latest.thumbnail} width={480} height={360} alt="" loading="lazy" decoding="async" /> : <Emoji id="dragon" size={80} />}
              <span className="yt-play" aria-hidden="true">
                <Play />
              </span>
            </a>
            <div className="proj-body">
              <div className="proj-head">
                <h3>{yt.name}</h3>
                <span className="status">{t.studio.onAir} · YOUTUBE</span>
              </div>
              <p>{yt.description[lang]}</p>
              <div className="pl-tags" style={{ marginBottom: 20 }}>
                {[yt.series, ...yt.tools].map((x) => (
                  <span key={x} className="tag">
                    {x}
                  </span>
                ))}
              </div>
              <div className="proj-links">
                <a className="btn btn-primary" href={latest ? watch(latest.id) : yt.url} target="_blank" rel="noopener noreferrer">
                  <Play /> {t.home.watchLatest}
                </a>
                <a className="btn btn-ghost" href={yt.url} target="_blank" rel="noopener noreferrer">
                  {yt.handle} <ArrowUpRight />
                </a>
              </div>
            </div>
          </article>
        </div>

        {feed.videos.length > 0 && (
          <>
            <h3 className="studio-h3">{t.studio.latestVideos}</h3>
            <ul className="vids">
              {feed.videos.slice(0, 6).map((v) => (
                <li key={v.id}>
                  <a className="vid reveal" href={watch(v.id)} target="_blank" rel="noopener noreferrer">
                    <span className="vid-pic">
                      <img src={v.thumbnail} width={480} height={360} alt="" loading="lazy" decoding="async" />
                      <span className="yt-play" aria-hidden="true">
                        <Play />
                      </span>
                    </span>
                    <span className="vid-title">{v.title}</span>
                    <time className="vid-date" dateTime={v.published}>
                      {fmtDate(v.published)}
                    </time>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
