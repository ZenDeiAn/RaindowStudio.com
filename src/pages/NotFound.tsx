import { Link } from 'react-router-dom';
import { useI18n } from '@/app/providers';
import { usePageMeta } from '@/lib/hooks';
import { Emoji } from '@/components/Emoji';

export default function NotFound() {
  const { t } = useI18n();
  usePageMeta(t.notFound.title);
  return (
    <div className="wrap nf">
      <div>
        <Emoji id="ghost" size={88} play="loop" className="nf-emo" />
        <div className="code">
          404
        </div>
        <h1 style={{ fontSize: 'clamp(24px, 3vw, 34px)', margin: '8px 0 0' }}>{t.notFound.title}</h1>
        <p>{t.notFound.text}</p>
        <Link className="btn btn-primary" to="/">
          {t.notFound.home}
        </Link>
      </div>
    </div>
  );
}
