import { Play } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { ChannelCard, feed, watchUrl as watch } from '@/components/ChannelCard';
import { Emoji } from '@/components/Emoji';
import { GameCard } from '@/components/GameCard';
import { PageHead } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { usePageMeta } from '@/lib/hooks';
import { site } from '../../content/site';

export default function Studio() {
  const { t, lang } = useI18n();
  usePageMeta(site.studio.name, t.studio.subtitle, lang);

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
          <ChannelCard />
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
