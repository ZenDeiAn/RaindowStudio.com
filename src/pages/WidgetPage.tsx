import { Component, Suspense, lazy, useMemo, type CSSProperties, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { DriveSyncButton } from '@/components/DriveSync';
import { usePageMeta } from '@/lib/hooks';
import { widgetById } from '@/widgets/meta';
import { WIDGET_ICONS, WIDGET_LOADERS } from '@/widgets/registry';
import NotFound from './NotFound';

class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  render() {
    return this.state.err ? <p className="empty">⚠ {this.state.err.message}</p> : this.props.children;
  }
}

export default function WidgetPage() {
  const { id = '' } = useParams();
  const { t, lang } = useI18n();
  const meta = widgetById(id);
  const Tool = useMemo(() => (WIDGET_LOADERS[id] ? lazy(WIDGET_LOADERS[id]) : null), [id]);
  usePageMeta(meta?.name[lang] ?? t.widgets.notFound, meta?.desc[lang]);
  if (!meta || !Tool) return <NotFound />;
  const Icon = WIDGET_ICONS[id];

  return (
    <div className="wrap page wshell">
      <div className="wshell-head reveal">
        <div>
          <Link to="/widgets" className="link-more">
            <ArrowLeft /> {t.widgets.back}
          </Link>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span className="wcard" style={{ padding: 0, minHeight: 0, '--c': meta.color } as CSSProperties}>
              <span className="wicon">{Icon && <Icon />}</span>
            </span>
            {meta.name[lang]}
          </h1>
          <p className="w-muted" style={{ marginTop: 8 }}>
            {meta.desc[lang]}
          </p>
        </div>
        <DriveSyncButton />
      </div>
      <div className="gcard wshell-body">
        <Boundary>
          <Suspense fallback={<p className="lbl-mono">{t.common.loading}</p>}>
            <Tool lang={lang} />
          </Suspense>
        </Boundary>
      </div>
    </div>
  );
}
