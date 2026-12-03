import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useI18n } from '@/app/providers';
import type { WidgetMeta } from '@/widgets/meta';
import { WIDGET_ICONS } from '@/widgets/registry';

export function WidgetCard({ w }: { w: WidgetMeta }) {
  const { lang, t } = useI18n();
  const Icon = WIDGET_ICONS[w.id];
  return (
    <Link to={`/widgets/${w.id}`} className="gcard tile wcard reveal" style={{ '--c': w.color } as CSSProperties}>
      <div className="wtop">
        <span className="wicon">{Icon && <Icon />}</span>
        {w.isNew && <span className="new">{t.common.newBadge}</span>}
      </div>
      <h3>{w.name[lang]}</h3>
      <p>{w.desc[lang]}</p>
      <span className="go">
        {t.widgets.open} <ArrowRight />
      </span>
    </Link>
  );
}
