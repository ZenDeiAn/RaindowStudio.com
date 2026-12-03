import { useEffect, type CSSProperties } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { AiFlow } from '@/components/AiFlow';
import { Emoji, type EmojiId } from '@/components/Emoji';
import { Socials } from '@/components/Footer';
import { PageHead } from '@/components/ui';
import { allPosts } from '@/content/posts';
import { avatars, imgProps } from '@/content/media';
import { usePageMeta } from '@/lib/hooks';
import { site } from '../../content/site';

const AI_POST = 'built-with-claude-code';

export default function About() {
  const { t, lang } = useI18n();
  const { hash } = useLocation();
  usePageMeta(t.nav.about, site.intro[lang], lang);
  const aiPost = allPosts.find((p) => p.slug === AI_POST);

  // /about#ai from the home page's AI tile
  useEffect(() => {
    if (!hash) return;
    const id = window.setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    return () => window.clearTimeout(id);
  }, [hash]);

  return (
    <div className="wrap page">
      <PageHead kicker={t.about.kicker} title={t.about.title} emoji="waving-hand" />
      <div className="about-grid">
        <div className="avatars reveal">
          {avatars.map((a, i) => (
            <div className="av" key={a.id}>
              <img {...imgProps(a, i === 0 ? '(max-width: 860px) 60vw, 360px' : '(max-width: 860px) 40vw, 240px', { eager: i === 0, target: 512 })} alt={i === 0 ? site.brand : ''} />
            </div>
          ))}
        </div>
        <div className="gcard about-block reveal">
          <p dangerouslySetInnerHTML={{ __html: t.about.p1(`${site.name[lang]} (${site.altNames[lang]})`) }} />
          <p dangerouslySetInnerHTML={{ __html: t.about.p2 }} />
          <div className="pillar-row" aria-hidden="true">
            {site.pillars.map((p) => (
              <span key={p.id} style={{ '--c': p.color } as CSSProperties}>
                <Emoji id={p.emoji as EmojiId} size={22} /> {p.title[lang]}
              </span>
            ))}
          </div>
          <div style={{ marginTop: 24 }}>
            <span className="lbl-mono">{t.about.findMe}</span>
            <Socials />
          </div>
        </div>
      </div>

      <section className="about-sec" aria-labelledby="pillars-title">
        <span className="lbl-mono" id="pillars-title">
          {t.about.pillars}
        </span>
        <div className="pillars">
          {site.pillars.map((p) => {
            const ext = p.href.startsWith('http');
            const cta = (
              <>
                {p.cta[lang]} {ext ? <ArrowUpRight /> : <ArrowRight />}
              </>
            );
            return (
              <article key={p.id} className="gcard pillar reveal" style={{ '--c': p.color } as CSSProperties}>
                <Emoji id={p.emoji as EmojiId} size={56} className="pl-emo" />
                <h3>{p.title[lang]}</h3>
                <p>{p.blurb[lang]}</p>
                <ul className="skills">
                  {p.skills[lang].map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <div className="chips">
                  {p.tags.map((tag) => (
                    <span className="chip" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
                {ext ? (
                  <a className="link-more" href={p.href} target="_blank" rel="noopener noreferrer">
                    {cta}
                  </a>
                ) : p.href.startsWith('/about') ? null : (
                  <Link className="link-more" to={p.href}>
                    {cta}
                  </Link>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="about-sec" id="ai" aria-labelledby="ai-title">
        <div className="kicker">{t.about.aiKicker}</div>
        <h2 id="ai-title" className="about-h2">
          {t.about.aiTitle} <Emoji id="robot" size={40} play="view" className="head-emo" />
        </h2>
        <p className="w-muted" style={{ margin: '8px 0 22px' }}>
          {t.about.aiIntro}
        </p>
        <AiFlow />
        {aiPost && (
          <Link className="link-more" to={`/blog/${AI_POST}`} style={{ marginTop: 18 }}>
            {t.about.aiReadPost} <ArrowRight />
          </Link>
        )}
      </section>

      <section className="gcard about-block lang-skills reveal" aria-label={t.about.languages}>
        <span className="lbl-mono">{t.about.languages}</span>
        <ul className="lang-list">
          {site.languages.map((l) => (
            <li key={l.glyph}>
              <span className="lang-glyph" aria-hidden="true">
                {l.glyph}
              </span>
              <div className="lang-txt">
                <b>{l.name[lang]}</b>
                <span>{l.note[lang]}</span>
                <span className="lang-bar" role="img" aria-label={`${l.level} / 5`}>
                  {[1, 2, 3, 4, 5].map((k) => (
                    <i key={k} className={k <= l.level ? 'on' : undefined} />
                  ))}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="about-cols">
        <section className="gcard about-block reveal">
          <span className="lbl-mono">{t.about.interests}</span>
          <div className="chips">
            {site.interests.map((s) => (
              <span className="chip emo-chip" key={s.label}>
                <Emoji id={s.emoji as EmojiId} size={20} /> {s.label}
              </span>
            ))}
          </div>
        </section>
        <section className="gcard about-block reveal">
          <span className="lbl-mono">{t.about.mottos}</span>
          <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
            {site.mottos[lang].map((m) => (
              <p className="motto" key={m}>
                {m}
              </p>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
