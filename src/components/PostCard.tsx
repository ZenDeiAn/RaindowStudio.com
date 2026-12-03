import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { versionFor } from '@/content/posts';
import { imgProps } from '@/content/media';
import { fmtDate } from '@/lib/format';
import { LANGS, type PostMeta } from '@/lib/types';
import { CATEGORY_EMOJI, Emoji } from './Emoji';



export function PostCard({ post, isNew, eager }: { post: PostMeta; isNew?: boolean; eager?: boolean }) {
  const { lang, t } = useI18n();
  const { v } = versionFor(post, lang);
  const pixel = post.cover?.srcset.length === 1;
  return (
    <article className="gcard post reveal">
      <div className={`cover${post.cover ? '' : ' noimg'}`}>
        {post.draft ? <span className="badge draft">{t.common.draft}</span> : isNew && <span className="badge">{t.common.newBadge}</span>}
        {post.cover ? (
          <img {...imgProps(post.cover, '(max-width: 640px) 100vw, (max-width: 980px) 50vw, 400px', { eager, target: 640 })} alt="" className={pixel ? 'pixel' : undefined} />
        ) : (
          <Emoji id={CATEGORY_EMOJI[post.category]} size={80} className="cover-emo" />
        )}
      </div>
      <div className="post-body">
        <div className="meta">
          <time dateTime={post.date}>{fmtDate(post.date)}</time>
          <span aria-hidden="true">·</span>
          <span className="tag">{t.blog.categories[post.category]}</span>
          {post.tags.slice(0, 2).map((tag) => (
            <span key={tag} className="tag m">
              {tag}
            </span>
          ))}
        </div>
        <h3>
          <Link to={`/blog/${post.slug}`}>{v.title}</Link>
        </h3>
        <p>{v.summary}</p>
        <span className="read">
          {t.common.readPost} · {t.common.minRead(v.readingMinutes)}
          <ArrowRight />
          <span className="langs" style={{ marginLeft: 'auto' }} aria-label={post.langs.join(', ')}>
            {LANGS.filter((l) => post.langs.includes(l)).map((l) => (
              <span key={l} className={l === lang ? 'on' : undefined}>
                {l.toUpperCase()}
              </span>
            ))}
          </span>
        </span>
      </div>
    </article>
  );
}
