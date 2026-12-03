// Pure text helpers for the Instagram caption tool (no DOM, no React) — unit-tested in text.test.ts.

/** Instagram's caption limit (characters). */
export const IG_CHAR_LIMIT = 2200;
/** U+2800 BRAILLE PATTERN BLANK — renders as empty space but is not whitespace, so Instagram keeps the line. */
export const BRAILLE_BLANK = '⠀';

type SegmenterCtor = typeof Intl.Segmenter;
const Segmenter: SegmenterCtor | undefined = (Intl as { Segmenter?: SegmenterCtor }).Segmenter;
let segmenter: Intl.Segmenter | null = null;

/** User-perceived characters (grapheme clusters): "👍🏽" and "한" count as 1. */
export function countGraphemes(text: string): number {
  if (!text) return 0;
  if (Segmenter) {
    segmenter ??= new Segmenter(undefined, { granularity: 'grapheme' });
    let n = 0;
    const it = segmenter.segment(text)[Symbol.iterator]();
    while (!it.next().done) n++;
    return n;
  }
  return Array.from(text).length;
}

export const normalizeNewlines = (text: string) => text.replace(/\r\n?/g, '\n');

// A hashtag: "#" not preceded by a word char, "&" (HTML entity) or "/" (URL fragment),
// followed by letters (any script, incl. Hangul/CJK), combining marks, digits or "_".
const TAG_SRC = String.raw`(?<![\p{L}\p{M}\p{N}_&/#])#([\p{L}\p{M}\p{N}_]+)`;
const tagRe = () => new RegExp(TAG_SRC, 'gu');
const hasLetter = /[\p{L}_]/u; // "#2024" alone is not a hashtag on Instagram

/** Hashtags in order of appearance, including the "#", as written (duplicates kept). */
export function extractHashtags(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(tagRe())) {
    if (hasLetter.test(m[1])) out.push(`#${m[1]}`);
  }
  return out;
}

/** Hashtags compare case-insensitively on Instagram. */
export const tagKey = (tag: string) => tag.replace(/^#/, '').toLocaleLowerCase();

export interface TagInfo {
  tag: string; // first spelling seen, with "#"
  count: number;
}

/** Unique hashtags (first spelling wins) with how often each appears. */
export function summarizeHashtags(tags: string[]): TagInfo[] {
  const map = new Map<string, TagInfo>();
  for (const tag of tags) {
    const k = tagKey(tag);
    const hit = map.get(k);
    if (hit) hit.count++;
    else map.set(k, { tag, count: 1 });
  }
  return [...map.values()];
}

/** @mentions (Instagram usernames: ASCII letters, digits, "." and "_", up to 30). Emails are ignored. */
export function extractMentions(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?<![\p{L}\p{N}_.@])@([A-Za-z0-9._]{1,30})/gu)) {
    const name = m[1].replace(/\.+$/, '');
    if (name) out.push(`@${name}`);
  }
  return out;
}

export function countLines(text: string): number {
  return text ? normalizeNewlines(text).split('\n').length : 0;
}

/**
 * Instagram collapses empty lines (and drops line breaks after trailing spaces).
 * Replace each blank line with a braille blank, trim trailing spaces, and drop blank lines at the start/end.
 */
export function prepareForInstagram(text: string): string {
  const lines = normalizeNewlines(text)
    .split('\n')
    .map((l) => l.trimEnd());
  const isBlank = (l: string) => l.trim() === '' || l.trim() === BRAILLE_BLANK;
  let a = 0;
  let b = lines.length;
  while (a < b && isBlank(lines[a])) a++;
  while (b > a && isBlank(lines[b - 1])) b--;
  return lines
    .slice(a, b)
    .map((l) => (isBlank(l) ? BRAILLE_BLANK : l))
    .join('\n');
}

/** Remove every occurrence of `tag` (case-insensitive, whole tag only); lines left empty by the removal are dropped. */
export function removeHashtag(text: string, tag: string): string {
  const key = tagKey(tag);
  const out: string[] = [];
  for (const line of normalizeNewlines(text).split('\n')) {
    let changed = false;
    const next = line.replace(tagRe(), (all: string, name: string) => {
      if (name.toLocaleLowerCase() !== key) return all;
      changed = true;
      return '';
    });
    if (!changed) {
      out.push(line);
      continue;
    }
    const tidy = next.replace(/[ \t]{2,}/g, ' ').trim();
    if (tidy) out.push(tidy);
  }
  return out.join('\n');
}

const isHashtagLine = (line: string) => {
  const t = line.trim();
  return t !== '' && t.replace(tagRe(), '').trim() === '';
};

/** Append hashtags that aren't in the text yet: onto a trailing hashtag-only line, or after a blank line. */
export function appendHashtags(text: string, tags: string[]): string {
  const have = new Set(extractHashtags(text).map(tagKey));
  const add: string[] = [];
  for (const raw of tags) {
    const tag = raw.startsWith('#') ? raw : `#${raw}`;
    const k = tagKey(tag);
    if (!k || have.has(k)) continue;
    have.add(k);
    add.push(tag);
  }
  if (!add.length) return text;
  const body = normalizeNewlines(text).trimEnd();
  if (!body.trim()) return add.join(' ');
  const lines = body.split('\n');
  if (isHashtagLine(lines[lines.length - 1])) return `${body} ${add.join(' ')}`;
  return `${body}\n\n${add.join(' ')}`;
}
