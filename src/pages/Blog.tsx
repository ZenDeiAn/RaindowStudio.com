import { useSearchParams } from 'react-router-dom';
import { useI18n } from '@/app/providers';
import { PostCard } from '@/components/PostCard';
import { PageHead } from '@/components/ui';
import { allPosts, allTags } from '@/content/posts';
import { usePageMeta } from '@/lib/hooks';
import { POST_CATEGORIES } from '@/lib/types';

export default function Blog() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const tag = params.get('tag');
  const cat = params.get('cat');
  usePageMeta(t.nav.blog, t.blog.subtitle, lang);

  const posts = allPosts.filter((p) => (!tag || p.tags.includes(tag)) && (!cat || p.category === cat));
  const cats = POST_CATEGORIES.filter((c) => allPosts.some((p) => p.category === c));
  const tags = allTags();

  const set = (k: 'tag' | 'cat', v: string | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  return (
    <div className="wrap page">
      <PageHead title={t.blog.title} emoji="writing-hand">
        <p>{t.blog.subtitle}</p>
      </PageHead>

      <div className="fbar reveal" role="group" aria-label="Filter">
        <button className="fchip" aria-pressed={!tag && !cat} onClick={() => setParams({}, { replace: true })}>
          {t.blog.all}
          <span className="n">{allPosts.length}</span>
        </button>
        {cats.map((c) => (
          <button key={c} className="fchip" aria-pressed={cat === c} onClick={() => set('cat', cat === c ? null : c)}>
            {t.blog.categories[c]}
          </button>
        ))}
        {tags.map(({ tag: tg, n }) => (
          <button key={tg} className="fchip" aria-pressed={tag === tg} onClick={() => set('tag', tag === tg ? null : tg)}>
            #{tg}
            <span className="n">{n}</span>
          </button>
        ))}
      </div>

      {posts.length ? (
        <div className="posts">
          {posts.map((p, i) => (
            <PostCard key={p.slug} post={p} isNew={i === 0 && !tag && !cat} eager={i < 2} />
          ))}
        </div>
      ) : (
        <p className="empty">{t.blog.empty}</p>
      )}
    </div>
  );
}
