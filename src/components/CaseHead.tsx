// Header of a "case" post (portfolio case study): kicker, big title, lead, the kit as icons joined by "+", facts.
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { GearIcon, PostVersion } from '@/lib/types';

// Original line drawings (not product photos): a mirrorless body, a zoom lens, a round reflector, a small LED light,
// an AI-generated clip (frame + sparkle) and an editing timeline (two clips + playhead).
// pathLength={1} on every stroke lets the CSS draw them in (case.css).
const ICONS: Record<GearIcon, ReactNode> = {
  camera: (
    <>
      <path pathLength={1} d="M8 22h10l3-6h14l3 6h10a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V25a3 3 0 0 1 3-3Z" />
      <circle pathLength={1} cx="28" cy="35" r="10" />
      <circle pathLength={1} cx="28" cy="35" r="5.5" />
      <path pathLength={1} d="M42 28h5M9 17h6" />
    </>
  ),
  lens: (
    <>
      <rect pathLength={1} x="5" y="20" width="7" height="16" rx="1.5" />
      <rect pathLength={1} x="12" y="13" width="25" height="30" rx="2.5" />
      <path pathLength={1} d="M37 16h8a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4h-8" />
      <path pathLength={1} d="M18 13v30M23 13v30M28 13v30" />
      <path pathLength={1} d="M32 22v12" />
    </>
  ),
  reflector: (
    <>
      <circle pathLength={1} cx="28" cy="28" r="20" />
      <circle pathLength={1} cx="28" cy="28" r="15.5" />
      <path pathLength={1} d="M19 31l12-12M23 37l14-14M31 38l7-7" />
    </>
  ),
  light: (
    <>
      <rect pathLength={1} x="9" y="12" width="32" height="22" rx="3" />
      <path pathLength={1} d="M16 19h18M16 23h18M16 27h18M25 34v8M17 46h16M45 16l5-3M46 23h6M45 30l5 3" />
    </>
  ),
  ai: (
    <>
      <path pathLength={1} d="M30 15H10a3 3 0 0 0-3 3v26a3 3 0 0 0 3 3h32a3 3 0 0 0 3-3V30" />
      <path pathLength={1} d="M21 24.5v13l11-6.5-11-6.5Z" />
      <path pathLength={1} d="M42 6c.9 5.2 2.8 7.1 8 8-5.2.9-7.1 2.8-8 8-.9-5.2-2.8-7.1-8-8 5.2-.9 7.1-2.8 8-8Z" />
      <path pathLength={1} d="M13 53h30" />
    </>
  ),
  edit: (
    <>
      <rect pathLength={1} x="5" y="22" width="19" height="16" rx="3" />
      <rect pathLength={1} x="33" y="22" width="18" height="16" rx="3" />
      <path pathLength={1} d="M28.5 12v36M24.5 10h8l-4 5-4-5Z" />
      <path pathLength={1} d="M10 30h9M38 30h8M5 46h16M36 46h15" />
    </>
  ),
};

function GearIconSvg({ icon }: { icon: GearIcon }) {
  return (
    <svg viewBox="0 0 56 56" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[icon]}
    </svg>
  );
}

export function CaseHead({ kicker, v, meta, shotWith }: { kicker: string; v: PostVersion; meta: ReactNode; shotWith: string }) {
  return (
    <header className="case-head reveal">
      <div className="case-kicker">{kicker}</div>
      <h1>{v.title}</h1>
      <p className="case-lead">{v.summary}</p>
      {!!v.links?.length && (
        <p className="case-links">
          {v.links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
              {l.label}
              <ArrowUpRight aria-hidden="true" />
            </a>
          ))}
        </p>
      )}
      {!!v.gear?.length && (
        <div className="case-gear" role="group" aria-label={v.gearLabel ?? shotWith}>
          <span className="case-gear-h">{v.gearLabel ?? shotWith}</span>
          <ul>
            {v.gear.map((g, i) => (
              <Fragment key={g.name}>
                {i > 0 && (
                  <li className="plus" aria-hidden="true" style={{ '--i': i } as CSSProperties}>
                    +
                  </li>
                )}
                <li className="item" style={{ '--i': i } as CSSProperties}>
                  <span className="ico">
                    <GearIconSvg icon={g.icon} />
                  </span>
                  <span className="txt">
                    <b>{g.name}</b>
                    {g.note && <small>{g.note}</small>}
                  </span>
                </li>
              </Fragment>
            ))}
          </ul>
        </div>
      )}
      {!!v.facts?.length && (
        <dl className="case-facts">
          {v.facts.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="post-meta">{meta}</div>
    </header>
  );
}
