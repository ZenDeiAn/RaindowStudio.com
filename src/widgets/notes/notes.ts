// Pure helpers for the notes tool.

export interface Note {
  id: string;
  body: string;
  updatedAt: number;
}

export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export const createNote = (now: number, body = '', id: string = newId()): Note => ({ id, body, updatedAt: now });

/** First non-empty line, without a leading Markdown heading/quote/list marker. '' when the note is blank. */
export function noteTitle(body: string, max = 80): string {
  for (const line of body.split(/\r?\n/)) {
    const s = line
      .replace(/^\s{0,3}(#{1,6}\s+|>\s*|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+)/, '')
      .replace(/\s+#+\s*$/, '')
      .trim();
    if (s) return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  }
  return '';
}

/** Short preview: the first non-empty line after the title line. */
export function noteSnippet(body: string, max = 90): string {
  const lines = body.split(/\r?\n/).map((l) => l.trim());
  const first = lines.findIndex(Boolean);
  const rest = lines.slice(first + 1).find(Boolean) ?? '';
  return rest.length > max ? `${rest.slice(0, max - 1)}…` : rest;
}

// Han ideographs, Japanese kana: written without spaces, so each character counts as a word.
// (Hangul is space-separated, so Korean is counted by spaces like English.)
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const WORDLIKE = /[\p{L}\p{N}]/u;

export function countStats(text: string): { chars: number; words: number } {
  let chars = 0;
  for (const ch of text) if (ch !== '\n' && ch !== '\r') chars++;
  const cjk = text.match(CJK)?.length ?? 0;
  const rest = text.replace(CJK, ' ');
  const words = rest.split(/\s+/).filter((w) => WORDLIKE.test(w)).length;
  return { chars, words: words + cjk };
}

/** Newest first. */
export const sortNotes = (notes: Note[]): Note[] => notes.slice().sort((a, b) => b.updatedAt - a.updatedAt);

/** Case-insensitive match of every whitespace-separated term against the body. */
export function searchNotes(notes: Note[], query: string): Note[] {
  const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const sorted = sortNotes(notes);
  if (!terms.length) return sorted;
  return sorted.filter((n) => {
    const b = n.body.toLocaleLowerCase();
    return terms.every((t) => b.includes(t));
  });
}

/** Import the old site's single notepad (localStorage "rs_notepad", a plain string). */
export function parseLegacy(raw: string, now: number = Date.now()): Note[] {
  let text = raw;
  // be lenient if it was ever stored JSON-encoded
  if (raw.startsWith('"')) {
    try {
      const v: unknown = JSON.parse(raw);
      if (typeof v === 'string') text = v;
    } catch {
      /* keep raw */
    }
  }
  return text.trim() ? [createNote(now, text, 'legacy-notepad')] : [];
}

/** A safe file name for "Export .md". */
export function fileNameFor(body: string, fallback = 'note'): string {
  const base = noteTitle(body, 60)
    .replace(/…$/, '')
    .replace(/[\\/:*?"<>|#\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  return `${base || fallback}.md`;
}

/** Validate persisted data. */
export function sanitizeNotes(raw: unknown): Note[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Note[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Partial<Record<keyof Note, unknown>>;
    if (typeof o.body !== 'string') continue;
    let id = typeof o.id === 'string' && o.id ? o.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    out.push({ id, body: o.body, updatedAt: typeof o.updatedAt === 'number' ? o.updatedAt : 0 });
  }
  return out;
}
