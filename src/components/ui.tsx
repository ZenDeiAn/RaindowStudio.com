import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Emoji, type EmojiId } from './Emoji';

/** ['plain ', 'accent', ' plain'] → text with a neon gradient middle part */
export function Parts({ parts }: { parts: readonly string[] }) {
  return (
    <>
      {parts[0]}
      {parts[1] && <span className="acc">{parts[1]}</span>}
      {parts[2]}
    </>
  );
}

export function SectionHead({ kicker, title, id, more, emoji }: { kicker: string; title: readonly string[]; id: string; more?: { to: string; label: string }; emoji?: EmojiId }) {
  return (
    <div className="sec-head reveal">
      <div>
        <div className="kicker">{kicker}</div>
        <h2 id={id}>
          <Parts parts={title} />
          {emoji && <Emoji id={emoji} size={40} play="view" className="head-emo" />}
        </h2>
      </div>
      {more && (
        <Link className="link-more" to={more.to}>
          {more.label} <ArrowRight />
        </Link>
      )}
    </div>
  );
}

export function PageHead({ kicker, title, children, emoji }: { kicker?: string; title: readonly string[]; children?: ReactNode; emoji?: EmojiId }) {
  return (
    <header className="page-head reveal">
      {kicker && <div className="kicker">{kicker}</div>}
      <h1>
        <Parts parts={title} />
        {emoji && <Emoji id={emoji} size={56} play="view" className="head-emo" />}
      </h1>
      {children}
    </header>
  );
}

export function External({ href, className, children, label }: { href: string; className?: string; children: ReactNode; label?: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
      {children}
    </a>
  );
}
