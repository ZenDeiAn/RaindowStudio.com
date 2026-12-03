import type { CSSProperties, ReactNode } from 'react';
import { Instagram, Mail, Rss, Youtube } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { site } from '../../content/site';

export function Socials({ className = 'socials', style, children }: { className?: string; style?: CSSProperties; children?: ReactNode }) {
  return (
    <div className={className} style={style}>
      <a className="icon-btn" href={site.instagram.url} target="_blank" rel="noopener noreferrer" aria-label={`Instagram @${site.instagram.handle}`}>
        <Instagram />
      </a>
      <a className="icon-btn" href={site.youtube.url} target="_blank" rel="noopener noreferrer" aria-label={`YouTube ${site.youtube.name}`}>
        <Youtube />
      </a>
      <a className="icon-btn" href={`mailto:${site.email}`} aria-label={`Email ${site.email}`}>
        <Mail />
      </a>
      {children}
    </div>
  );
}

export function Footer() {
  const { t, lang } = useI18n();
  const rss = lang === 'ko' ? '/rss.xml' : `/rss.${lang}.xml`;
  return (
    <footer>
      <div className="wrap">
        <Socials style={{ margin: 0 }}>
          <a className="icon-btn" href={rss} aria-label={t.footer.rss}>
            <Rss />
          </a>
        </Socials>
        <div className="foot-r">
          <small>
            © {new Date().getFullYear()} {site.brand} · {site.studio.name}
          </small>
          <div className="foot-links">
            <a className="small" href="/privacy-policy/TrapIt.html">
              {t.footer.privacyTrapIt}
            </a>
            <a className="small" href="/emoji/LICENSE.txt">
              {t.footer.emojiCredit}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
