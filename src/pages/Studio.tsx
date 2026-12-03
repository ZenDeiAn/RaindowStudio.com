import { useI18n } from '@/app/providers';
import { GameCard } from '@/components/GameCard';
import { PageHead } from '@/components/ui';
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
      <div className="projects">
        {site.studio.games.map((g) => (
          <GameCard key={g.id} game={g} />
        ))}
      </div>
    </div>
  );
}
