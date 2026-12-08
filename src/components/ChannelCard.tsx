// The YouTube channel (Storyforge) as a project card: latest video as the cover, series + tools, links.
import { ArrowUpRight, Play } from 'lucide-react';
import { useI18n } from '@/app/providers';
import type { YoutubeFeed } from '@/lib/types';
import { Emoji } from './Emoji';
import { site } from '../../content/site';
import youtubeFeed from '../../content/generated/youtube.json';

export const feed = youtubeFeed as YoutubeFeed;
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export function ChannelCard() {
  const { t, lang } = useI18n();
  const yt = site.youtube;
  const latest = feed.videos[0];
  const href = latest ? watchUrl(latest.id) : yt.url;
  return (
    <article className="gcard proj reveal">
      <a className={`cover${latest ? '' : ' noimg'}`} href={href} target="_blank" rel="noopener noreferrer" aria-label={latest ? latest.title : yt.name}>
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
          {[...yt.series, ...yt.tools].map((x) => (
            <span key={x} className="tag">
              {x}
            </span>
          ))}
        </div>
        <div className="proj-links">
          <a className="btn btn-primary" href={href} target="_blank" rel="noopener noreferrer">
            <Play /> {t.home.watchLatest}
          </a>
          <a className="btn btn-ghost" href={yt.url} target="_blank" rel="noopener noreferrer">
            {yt.handle} <ArrowUpRight />
          </a>
        </div>
      </div>
    </article>
  );
}
