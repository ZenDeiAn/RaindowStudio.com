// Gallery photo info (date, place, tags): pure helpers shared by the Gallery page, the lightbox,
// the search index and the dev-only info editor. Unit-tested in gallery-meta.test.ts.
import type { Lang, Photo } from './types';

export const MAX_TAG_LENGTH = 40;
export const MAX_TAGS_PER_PHOTO = 30;
export const MAX_PLACE_LENGTH = 120;
/** Offset used when a date has none, or is in UTC (`Z`). Same default as the media script. */
export const DEFAULT_OFFSET = '+09:00';

/** "  #Tokyo   trip " → "Tokyo trip". Returns '' for nothing usable. */
export function normalizeTag(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/^[\s#＃]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TAG_LENGTH)
    .trim();
}

/** Trimmed, single-line place name ('' for nothing). */
export function normalizePlace(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLACE_LENGTH)
    .trim();
}

export interface TagCount {
  tag: string;
  count: number;
}

/** Every tag used by the photos with its photo count: most used first, then alphabetical. */
export function collectTags(photos: readonly Pick<Photo, 'tags'>[]): TagCount[] {
  const counts = new Map<string, number>();
  for (const p of photos) for (const t of new Set(p.tags ?? [])) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Places already used, most used first (for the editor's suggestions). */
export function collectPlaces(photos: readonly Pick<Photo, 'place'>[]): string[] {
  const counts = new Map<string, number>();
  for (const p of photos) if (p.place) counts.set(p.place, (counts.get(p.place) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([place]) => place);
}

export function hasTag(p: Pick<Photo, 'tags'>, tag: string): boolean {
  return !!p.tags?.includes(tag);
}

/** Album and tag filters combined; `null` means "any". Keeps the input order. */
export function filterPhotos<T extends Pick<Photo, 'album' | 'tags'>>(photos: readonly T[], f: { album?: string | null; tag?: string | null }): T[] {
  return photos.filter((p) => (!f.album || p.album === f.album) && (!f.tag || hasTag(p, f.tag)));
}

/** Tag chips for the Gallery bar: counts within the album filter; the selected tag always stays visible. */
export function tagChips(photos: readonly Pick<Photo, 'album' | 'tags'>[], album: string | null, selected: string | null): TagCount[] {
  const chips = collectTags(filterPhotos(photos, { album }));
  if (selected && !chips.some((c) => c.tag === selected)) chips.unshift({ tag: selected, count: 0 });
  return chips;
}

// ---------- dates ----------

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;

function offsetMinutes(offset: string): number {
  const sign = offset[0] === '-' ? -1 : 1;
  return sign * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4, 6)));
}

/**
 * Wall-clock time of a photo in its own time zone: "2026-12-03T18:51:03+09:00" → { local: "2026-12-03T18:51", offset: "+09:00" }.
 * Dates in UTC (`Z`) or without an offset are shown in DEFAULT_OFFSET. `local` fits an <input type="datetime-local">.
 */
export function toWallTime(takenAt: string): { local: string; seconds: string; offset: string } | null {
  const m = ISO_RE.exec(takenAt);
  if (!m) return null;
  const ms = Date.parse(m[7] ? takenAt : `${takenAt}Z`);
  if (Number.isNaN(ms)) return null;
  const offset = m[7] && m[7] !== 'Z' ? m[7] : DEFAULT_OFFSET;
  // no offset → the string already is wall time; Z → shift the instant into DEFAULT_OFFSET
  const wall = new Date(m[7] ? ms + offsetMinutes(offset) * 60_000 : ms).toISOString();
  return { local: wall.slice(0, 16), seconds: wall.slice(17, 19), offset };
}

/** Inverse of toWallTime: ("2026-12-03T18:51", "+09:00") → "2026-12-03T18:51:00+09:00". Null for an invalid value. */
export function fromWallTime(local: string, offset: string = DEFAULT_OFFSET, seconds = '00'): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) || !/^[+-]\d{2}:\d{2}$/.test(offset) || !/^\d{2}$/.test(seconds)) return null;
  const iso = `${local}:${seconds}${offset}`;
  return isValidTakenAt(iso) ? iso : null;
}

/** A real calendar date-time with an explicit offset (what the info editor may write). */
export function isValidTakenAt(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-](\d{2}):(\d{2}))$/.exec(s);
  if (!m) return false;
  const [y, mo, d, h, mi, se] = m.slice(1, 7).map(Number);
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || h > 23 || mi > 59 || se > 59) return false;
  if (m[8] !== undefined && (Number(m[8]) > 14 || Number(m[9]) > 59)) return false;
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate(); // last day of that month
  return d >= 1 && d <= days;
}

const LOCALE: Record<Lang, string> = { ko: 'ko-KR', en: 'en-US', zh: 'zh-CN' };

// ---------- dates: a photo has a day (takenAt) and, for a trip, an optional last day (takenTo) ----------

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar day "YYYY-MM-DD". */
export function isValidDay(s: string): boolean {
  const m = DAY_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = m.slice(1).map(Number);
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12) return false;
  return d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

/** The photo's day in its own time zone: "2026-12-03T18:51:03+09:00" → "2026-12-03"; "2024-09-20" stays. */
export function photoDay(takenAt: string): string {
  if (DAY_RE.test(takenAt)) return takenAt;
  return toWallTime(takenAt)?.local.slice(0, 10) ?? takenAt.slice(0, 10);
}

type Dated = { takenAt: string; takenTo?: string };

/** Sort key: the last day of the photo (a trip sorts by when it ended). */
export function photoSortDay(p: Dated): string {
  return p.takenTo && p.takenTo > photoDay(p.takenAt) ? p.takenTo : photoDay(p.takenAt);
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);

/** Long, localized: "2024년 9월 20일~24일" / "September 20 – 24, 2024" / "2024年9月20日至24日". */
export function fmtPhotoDate(p: Dated, lang: Lang): string {
  const from = photoDay(p.takenAt);
  const f = new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: 'long', timeZone: 'UTC' });
  if (!isValidDay(from)) return from;
  if (!p.takenTo || p.takenTo <= from || !isValidDay(p.takenTo)) return f.format(utc(from));
  return f.formatRange(utc(from), utc(p.takenTo));
}

/** Short, numeric: "2024.09.20", "2024.09.20–24", "2024.09.28–10.02", "2024.12.30–2025.01.02". */
export function fmtPhotoDateShort(p: Dated): string {
  const from = photoDay(p.takenAt);
  const a = from.replace(/-/g, '.');
  const to = p.takenTo;
  if (!to || to <= from) return a;
  if (to.slice(0, 7) === from.slice(0, 7)) return `${a}–${to.slice(8)}`;
  if (to.slice(0, 4) === from.slice(0, 4)) return `${a}–${to.slice(5).replace('-', '.')}`;
  return `${a}–${to.replace(/-/g, '.')}`;
}
