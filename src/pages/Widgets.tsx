import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { PageHead } from '@/components/ui';
import { DriveSyncPanel } from '@/components/DriveSync';
import { WidgetCard } from '@/components/WidgetCard';
import { usePageMeta } from '@/lib/hooks';
import { WIDGETS, WIDGET_CATEGORIES, type WidgetCategory } from '@/widgets/meta';
import { exportAll, importAll } from '@/widgets/shared/storage';

export default function Widgets() {
  const { t, lang } = useI18n();
  const [cat, setCat] = useState<WidgetCategory | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  usePageMeta(t.nav.widgets, t.widgets.subtitle, lang);

  const list = cat ? WIDGETS.filter((w) => w.category === cat) : WIDGETS;
  const cats = WIDGET_CATEGORIES.filter((c) => WIDGETS.some((w) => w.category === c));

  const doExport = () => {
    const blob = new Blob([exportAll()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `deian-tools-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const doImport = async (f: File) => {
    try {
      importAll(await f.text());
      setMsg(t.widgets.imported);
    } catch {
      setMsg(t.widgets.importFailed);
    }
    window.setTimeout(() => setMsg(null), 2400);
  };

  return (
    <div className="wrap page">
      <PageHead kicker={t.widgets.kicker} title={t.widgets.title} emoji="hammer-and-wrench">
        <p>{t.widgets.subtitle}</p>
      </PageHead>
      <div className="fbar reveal" role="group">
        <button className="fchip" aria-pressed={!cat} onClick={() => setCat(null)}>
          {t.widgets.all}
          <span className="n">{WIDGETS.length}</span>
        </button>
        {cats.map((c) => (
          <button key={c} className="fchip" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {t.widgets.categories[c]}
            <span className="n">{WIDGETS.filter((w) => w.category === c).length}</span>
          </button>
        ))}
      </div>
      <div className="wgrid">
        {list.map((w) => (
          <WidgetCard key={w.id} w={w} />
        ))}
      </div>
      <DriveSyncPanel />
      <div className="backup reveal">
        <span className="grow">
          <b className="lbl-mono">{`// ${t.widgets.backupTitle}`}</b>
          <br />
          {t.widgets.backupText}
        </span>
        <button className="w-btn sm" onClick={doExport}>
          <Download /> {t.widgets.export}
        </button>
        <button className="w-btn sm" onClick={() => file.current?.click()}>
          <Upload /> {t.widgets.import}
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && void doImport(e.target.files[0])} />
        {msg && (
          <span className="lbl-mono" role="status" style={{ color: 'var(--lime)' }}>
            {msg}
          </span>
        )}
      </div>
    </div>
  );
}
