// Client-side search: MiniSearch + a tokenizer that splits Korean / Chinese runs into overlapping
// bigrams, so "카페" or "咖啡店" match without spaces. The post and photo indexes are lazily imported chunks.
import type MiniSearchType from 'minisearch';
import { WIDGETS } from '@/widgets/meta';
import type { Dict } from '@/i18n/ko';
import { fmtPhotoDateShort } from './gallery-meta';
import { LANGS, type Lang, type PhotoSearchDoc } from './types';

const CJK_RUN = /[ㄱ-ㆎ가-힣㐀-鿿豈-﫿]+/g;

export function tokenize(text: string): string[] {
  const out: string[] = [];
  const lower = text.toLowerCase().normalize('NFKC');
  // latin / digits words (CJK replaced by spaces)
  for (const w of lower.replace(CJK_RUN, ' ').split(/[^\p{L}\p{N}]+/u)) if (w) out.push(w);
  // CJK bigrams
  for (const run of lower.match(CJK_RUN) ?? []) {
    const chars = Array.from(run);
    if (chars.length === 1) out.push(chars[0]);
    for (let i = 0; i < chars.length - 1; i++) out.push(chars[i] + chars[i + 1]);
  }
  return out;
}

export type HitType = 'post' | 'photo' | 'tool' | 'page';
export interface Hit {
  id: string;
  type: HitType;
  title: string;
  summary: string;
  href: string;
  lang: Lang;
  score: number;
}

export interface Doc {
  id: string;
  type: HitType;
  lang: Lang;
  title: string;
  summary: string;
  tags: string;
  text: string;
  href: string;
  group: string; // dedupe key: one hit per post / tool / page
}

export interface PageEntry {
  path: string;
  names: Record<Lang, string>;
}

/** One search doc per language for each gallery photo with a place, tags or caption. */
export function photoDocs(photos: readonly PhotoSearchDoc[]): Doc[] {
  const docs: Doc[] = [];
  for (const p of photos) {
    const tags = p.tags ?? [];
    for (const l of LANGS) {
      const caption = p.caption?.[l] || '';
      const tagLine = tags.map((t) => `#${t}`).join(' ');
      const date = fmtPhotoDateShort(p);
      const title = caption || p.place || tagLine || date;
      const summary = [title !== p.place ? p.place : '', date, title !== tagLine ? tagLine : '']
        .filter(Boolean)
        .join(' · ');
      const otherCaptions = Object.values(p.caption ?? {}).filter((c) => c && c !== caption);
      docs.push({ id: `photo:${p.id}:${l}`, type: 'photo', lang: l, title, summary, tags: [...tags, p.place ?? ''].join(' '), text: otherCaptions.join(' '), href: `/gallery/${p.id}`, group: `photo:${p.id}` });
    }
  }
  return docs;
}

let indexPromise: Promise<MiniSearchType<Doc>> | null = null;

export function loadIndex(pages: PageEntry[]): Promise<MiniSearchType<Doc>> {
  indexPromise ??= (async () => {
    const [{ default: MiniSearch }, { default: postDocs }, { default: photos }] = await Promise.all([
      import('minisearch'),
      import('virtual:search-docs'),
      import('virtual:search-photos'),
    ]);
    const docs: Doc[] = [];
    for (const p of postDocs) {
      docs.push({ id: p.id, type: 'post', lang: p.lang, title: p.title, summary: p.summary, tags: p.tags, text: p.text, href: `/blog/${p.slug}`, group: `post:${p.slug}` });
    }
    docs.push(...photoDocs(photos));
    for (const w of WIDGETS) {
      for (const l of LANGS) {
        docs.push({ id: `tool:${w.id}:${l}`, type: 'tool', lang: l, title: w.name[l], summary: w.desc[l], tags: w.keywords[l].join(' '), text: '', href: `/widgets/${w.id}`, group: `tool:${w.id}` });
      }
    }
    for (const pg of pages) {
      for (const l of LANGS) {
        docs.push({ id: `page:${pg.path}:${l}`, type: 'page', lang: l, title: pg.names[l], summary: pg.path, tags: Object.values(pg.names).join(' '), text: '', href: pg.path, group: `page:${pg.path}` });
      }
    }
    const ms = new MiniSearch<Doc>({
      fields: ['title', 'tags', 'summary', 'text'],
      storeFields: ['type', 'lang', 'title', 'summary', 'href', 'group'],
      tokenize,
      processTerm: (t) => t,
      searchOptions: { boost: { title: 4, tags: 2.5, summary: 1.5 }, prefix: true, fuzzy: (term) => (/^[a-z]{5,}$/.test(term) ? 0.2 : false), combineWith: 'AND' },
    });
    ms.addAll(docs);
    return ms;
  })();
  return indexPromise;
}

/** Search and keep the best version per post/tool/page, preferring the UI language. */
export async function search(query: string, lang: Lang, pages: PageEntry[]): Promise<Hit[]> {
  const q = query.trim();
  if (!q) return [];
  const ms = await loadIndex(pages);
  const raw = ms.search(q);
  const best = new Map<string, Hit>();
  for (const r of raw) {
    const s = r as unknown as Doc & { score: number };
    const score = s.score * (s.lang === lang ? 1.6 : 1);
    const prev = best.get(s.group);
    if (!prev || score > prev.score) {
      best.set(s.group, { id: s.id, type: s.type, title: s.title, summary: s.type === 'page' ? '' : s.summary, href: s.href, lang: s.lang, score });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 30);
}

export function pageEntries(dicts: Record<Lang, Dict>): PageEntry[] {
  const pick = (k: keyof Dict['nav']) => ({ ko: dicts.ko.nav[k], en: dicts.en.nav[k], zh: dicts.zh.nav[k] }) as Record<Lang, string>;
  return [
    { path: '/', names: pick('home') },
    { path: '/blog', names: pick('blog') },
    { path: '/gallery', names: pick('gallery') },
    { path: '/studio', names: pick('studio') },
    { path: '/widgets', names: pick('widgets') },
    { path: '/about', names: pick('about') },
  ];
}
