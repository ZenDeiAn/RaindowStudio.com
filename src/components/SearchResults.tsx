import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Image, LayoutGrid, Wrench } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { en } from '@/i18n/en';
import { ko } from '@/i18n/ko';
import { zh } from '@/i18n/zh';
import { pageEntries, search, type Hit, type HitType } from '@/lib/search';

const PAGES = pageEntries({ ko, en, zh });
const ICON = { post: FileText, photo: Image, tool: Wrench, page: LayoutGrid } as const;
const ORDER: HitType[] = ['post', 'photo', 'tool', 'page'];

export function useSearch(query: string) {
  const { lang } = useI18n();
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!query.trim()) {
      setHits([]);
      return;
    }
    setLoading(true);
    const id = window.setTimeout(() => {
      void search(query, lang, PAGES).then((h) => {
        if (alive) {
          setHits(h);
          setLoading(false);
        }
      });
    }, 80);
    return () => {
      alive = false;
      window.clearTimeout(id);
    };
  }, [query, lang]);
  // flat order used for keyboard navigation = grouped display order
  const ordered = useMemo(() => ORDER.flatMap((type) => hits.filter((h) => h.type === type)), [hits]);
  return { hits: ordered, loading };
}

export function SearchResults({ hits, active, onPick, idPrefix = 'sr' }: { hits: Hit[]; active?: number; onPick?: () => void; idPrefix?: string }) {
  const { t } = useI18n();
  const label = { post: t.search.posts, photo: t.gallery.searchGroup, tool: t.search.tools, page: t.search.pages };
  let flat = -1;
  return (
    <div className="sres" role="listbox" aria-label={t.search.results(hits.length)}>
      {ORDER.map((type) => {
        const group = hits.filter((h) => h.type === type);
        if (!group.length) return null;
        const Icon = ICON[type];
        return (
          <section key={type} className="sgroup" aria-label={label[type]}>
            <h2>{label[type]}</h2>
            {group.map((h) => {
              flat++;
              return (
                <Link key={h.id} id={`${idPrefix}-${flat}`} to={h.href} className="sitem" role="option" aria-selected={active === flat} onClick={onPick}>
                  <span className="ic">
                    <Icon />
                  </span>
                  <span>
                    <b>{h.title}</b>
                    {h.summary && <small>{h.summary}</small>}
                  </span>
                </Link>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
