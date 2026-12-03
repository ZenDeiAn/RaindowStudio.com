import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { SearchResults, useSearch } from '@/components/SearchResults';
import { PageHead } from '@/components/ui';
import { usePageMeta } from '@/lib/hooks';

export default function Search() {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const { hits, loading } = useSearch(q);
  const input = useRef<HTMLInputElement>(null);
  usePageMeta(q ? `${t.nav.search}: ${q}` : t.nav.search, undefined, lang);
  useEffect(() => input.current?.focus(), []);

  return (
    <div className="wrap page" style={{ maxWidth: 860 }}>
      <PageHead kicker={t.search.kicker} title={t.search.title} emoji="magnifying-glass" />
      <div className="gcard sbox reveal in">
        <SearchIcon />
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
          placeholder={t.search.placeholder}
          aria-label={t.search.placeholder}
        />
      </div>
      <p className="lbl-mono" style={{ marginTop: 14 }} aria-live="polite">
        {q.trim() ? (loading && !hits.length ? t.common.loading : hits.length ? t.search.results(hits.length) : t.search.noResults) : t.search.hint}
      </p>
      <SearchResults hits={hits} />
    </div>
  );
}
