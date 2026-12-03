import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { SearchResults, useSearch } from './SearchResults';

/** Ctrl/⌘+K search palette (lazy-loaded the first time it opens). */
export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const { hits } = useSearch(q);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  useEffect(() => setActive(0), [hits]);
  useEffect(() => {
    document.getElementById(`cmdk-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, hits.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      const h = hits[active];
      if (h) {
        navigate(h.href);
        onClose();
      } else if (q.trim()) {
        navigate(`/search?q=${encodeURIComponent(q.trim())}`);
        onClose();
      }
    }
  };

  return createPortal(
    <div className="cmdk-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="presentation">
      <div className="cmdk" role="dialog" aria-modal="true" aria-label={t.nav.search} onKeyDown={onKey}>
        <div className="sbox">
          <Search />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.search.placeholder}
            aria-label={t.search.placeholder}
            aria-activedescendant={hits.length ? `cmdk-${active}` : undefined}
            aria-controls="cmdk-list"
            role="combobox"
            aria-expanded={hits.length > 0}
          />
          <span className="kbd w-kbd">Esc</span>
        </div>
        <div className="cmdk-list" id="cmdk-list">
          {q.trim() && !hits.length ? <p className="lbl-mono" style={{ padding: 16 }}>{t.search.noResults}</p> : <SearchResults hits={hits} active={active} onPick={onClose} idPrefix="cmdk" />}
          {!q.trim() && <p className="lbl-mono" style={{ padding: '10px 12px' }}>{t.search.hint}</p>}
        </div>
        <div className="cmdk-foot">
          <span>↑↓ {t.search.navigate}</span>
          <span>↵ {t.search.open}</span>
          <span>Esc {t.search.esc}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
