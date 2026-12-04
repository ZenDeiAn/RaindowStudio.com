// Owner-only photo info editing: request validation and manifest patching for the dev endpoint
// (vite-plugins/content.ts), plus tag-entry helpers for the editor UI. Never imported by public
// page code, so none of this reaches the production bundle. Unit-tested in gallery-meta-edit.test.ts.
import { MAX_PLACE_LENGTH, MAX_TAGS_PER_PHOTO, isValidDay, isValidTakenAt, normalizePlace, normalizeTag, photoDay } from './gallery-meta';
import { LANGS, type Lang, type MediaManifest, type PartialLocalized, type Photo } from './types';

export const GALLERY_META_ENDPOINT = '/__deian/gallery-meta';
export const MAX_CAPTION_LENGTH = 500;
/** The only Photo fields the info editor may change. */
export const META_FIELDS = ['takenAt', 'takenTo', 'place', 'tags', 'caption'] as const;

/**
 * One photo's changes. A field that is present replaces the stored value; a field that is absent is
 * left alone. An empty place / tag list / caption removes the field from the manifest.
 */
export interface MetaUpdate {
  id: string;
  takenAt?: string; // a day "YYYY-MM-DD" (or a full ISO date-time)
  takenTo?: string; // last day of a trip "YYYY-MM-DD"; "" removes it
  place?: string;
  tags?: string[];
  caption?: PartialLocalized;
}

export type MetaValidation = { ok: true; updates: MetaUpdate[] } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Validate and normalize `{ updates: MetaUpdate[] }` against the photo ids that exist. */
export function validateMetaBody(body: unknown, knownIds: ReadonlySet<string>): MetaValidation {
  if (!isObj(body) || !Array.isArray(body.updates)) return { ok: false, error: '"updates" must be an array' };
  if (body.updates.length > 5000) return { ok: false, error: 'too many updates' };
  const seen = new Set<string>();
  const updates: MetaUpdate[] = [];
  for (const [i, raw] of body.updates.entries()) {
    const at = `updates[${i}]`;
    if (!isObj(raw)) return { ok: false, error: `${at} must be an object` };
    const extra = Object.keys(raw).filter((k) => k !== 'id' && !(META_FIELDS as readonly string[]).includes(k));
    if (extra.length) return { ok: false, error: `${at}: field(s) not editable here: ${extra.join(', ')}` };
    const { id } = raw;
    if (typeof id !== 'string' || !knownIds.has(id)) return { ok: false, error: `${at}: unknown photo id ${JSON.stringify(id)}` };
    if (seen.has(id)) return { ok: false, error: `${at}: duplicate photo id ${id}` };
    seen.add(id);
    const u: MetaUpdate = { id };

    if ('takenAt' in raw) {
      if (typeof raw.takenAt !== 'string' || !(isValidDay(raw.takenAt) || isValidTakenAt(raw.takenAt))) {
        return { ok: false, error: `${at}: "takenAt" must be a day like 2024-09-20` };
      }
      u.takenAt = raw.takenAt;
    }
    if ('takenTo' in raw) {
      if (typeof raw.takenTo !== 'string' || (raw.takenTo !== '' && !isValidDay(raw.takenTo))) {
        return { ok: false, error: `${at}: "takenTo" must be a day like 2024-09-24, or "" to remove it` };
      }
      if (raw.takenTo && u.takenAt && raw.takenTo < photoDay(u.takenAt)) return { ok: false, error: `${at}: "takenTo" is before "takenAt"` };
      u.takenTo = raw.takenTo;
    }
    if ('place' in raw) {
      if (typeof raw.place !== 'string') return { ok: false, error: `${at}: "place" must be a string` };
      if (raw.place.trim().length > MAX_PLACE_LENGTH) return { ok: false, error: `${at}: "place" is longer than ${MAX_PLACE_LENGTH} characters` };
      u.place = normalizePlace(raw.place);
    }
    if ('tags' in raw) {
      if (!Array.isArray(raw.tags) || !raw.tags.every((t): t is string => typeof t === 'string')) {
        return { ok: false, error: `${at}: "tags" must be an array of strings` };
      }
      const tags = dedupeTags(raw.tags.map(normalizeTag).filter(Boolean));
      if (tags.length > MAX_TAGS_PER_PHOTO) return { ok: false, error: `${at}: more than ${MAX_TAGS_PER_PHOTO} tags` };
      u.tags = tags;
    }
    if ('caption' in raw) {
      if (!isObj(raw.caption)) return { ok: false, error: `${at}: "caption" must be an object like { "ko": "…" }` };
      const caption: PartialLocalized = {};
      for (const [k, v] of Object.entries(raw.caption)) {
        if (!(LANGS as readonly string[]).includes(k)) return { ok: false, error: `${at}: caption language must be one of ${LANGS.join(', ')}` };
        if (typeof v !== 'string') return { ok: false, error: `${at}: caption.${k} must be a string` };
        const text = v.replace(/\r\n?/g, '\n').trim();
        if (text.length > MAX_CAPTION_LENGTH) return { ok: false, error: `${at}: caption.${k} is longer than ${MAX_CAPTION_LENGTH} characters` };
        if (text) caption[k as keyof PartialLocalized] = text;
      }
      u.caption = caption;
    }
    updates.push(u);
  }
  return { ok: true, updates };
}

/**
 * Apply validated updates to the manifest in place. Touches only takenAt / place / tags / caption of
 * the listed photos; everything else (order, other fields, other photos) stays as it is.
 * Returns the number of photos that actually changed.
 */
export function applyMetaUpdates(manifest: MediaManifest, updates: readonly MetaUpdate[]): number {
  const byId = new Map(manifest.photos.map((p) => [p.id, p]));
  let changed = 0;
  for (const u of updates) {
    const p = byId.get(u.id);
    if (!p) continue;
    const before = JSON.stringify(pickMeta(p));
    if (u.takenAt !== undefined) p.takenAt = u.takenAt;
    if (u.takenTo !== undefined) setOrDelete(p, 'takenTo', u.takenTo && u.takenTo > photoDay(p.takenAt) ? u.takenTo : undefined);
    if (u.place !== undefined) setOrDelete(p, 'place', u.place || undefined);
    if (u.tags !== undefined) setOrDelete(p, 'tags', u.tags.length ? u.tags : undefined);
    if (u.caption !== undefined) setOrDelete(p, 'caption', Object.keys(u.caption).length ? u.caption : undefined);
    if (JSON.stringify(pickMeta(p)) !== before) changed++;
  }
  return changed;
}

function pickMeta(p: Photo) {
  return { takenAt: p.takenAt, takenTo: p.takenTo, place: p.place, tags: p.tags, caption: p.caption };
}

function setOrDelete<K extends 'takenTo' | 'place' | 'tags' | 'caption'>(p: Photo, key: K, value: Photo[K] | undefined) {
  if (value === undefined) delete p[key];
  else p[key] = value;
}

// ---------- tag entry (editor UI) ----------

/** Drop case-insensitive duplicates, keeping the first spelling. */
export function dedupeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  return tags.filter((t) => {
    const k = t.toLocaleLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Reuse the spelling of a tag that already exists ("tokyo" → "Tokyo"), so the filter chips do not split. */
export function canonicalTag(raw: string, known: readonly string[]): string {
  const t = normalizeTag(raw);
  const k = t.toLocaleLowerCase();
  return known.find((x) => x.toLocaleLowerCase() === k) ?? t;
}

/** Add what was typed ("a, b,c" → three tags) to a tag list: normalized, canonical spelling, no duplicates. */
export function addTags(current: readonly string[], typed: string, known: readonly string[] = []): string[] {
  const next = typed
    .split(/[,，、]/)
    .map((t) => canonicalTag(t, known))
    .filter(Boolean);
  return dedupeTags([...current, ...next]).slice(0, MAX_TAGS_PER_PHOTO);
}

export function removeTag(current: readonly string[], tag: string): string[] {
  return current.filter((t) => t !== tag);
}

// ---------- editor drafts ----------

/** What the editor form holds for one photo. */
export interface MetaDraft {
  day: string; // <input type="date">: the photo's day, or the first day of a trip
  to: string; // optional last day of a trip ("" = a single day)
  place: string;
  tags: string[];
  caption: Record<Lang, string>;
}

export function toDraft(p: Pick<Photo, 'takenAt' | 'takenTo' | 'place' | 'tags' | 'caption'>): MetaDraft {
  return {
    day: photoDay(p.takenAt),
    to: p.takenTo ?? '',
    place: p.place ?? '',
    tags: p.tags ? [...p.tags] : [],
    caption: { ko: p.caption?.ko ?? '', en: p.caption?.en ?? '', zh: p.caption?.zh ?? '' },
  };
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The update to send for one photo, or null when the form matches what is stored.
 * Only changed fields are included; a day that was not touched is never rewritten.
 * A last day equal to the first day means "a single day".
 */
export function draftUpdate(p: Pick<Photo, 'id' | 'takenAt' | 'takenTo' | 'place' | 'tags' | 'caption'>, d: MetaDraft): { update: MetaUpdate | null; error?: string } {
  const u: MetaUpdate = { id: p.id };
  if (!isValidDay(d.day)) return { update: null, error: 'Enter a valid date' };
  if (d.to && !isValidDay(d.to)) return { update: null, error: 'Enter a valid end date' };
  if (d.to && d.to < d.day) return { update: null, error: 'The end date is before the start date' };
  const to = d.to && d.to > d.day ? d.to : '';
  if (d.day !== photoDay(p.takenAt)) u.takenAt = d.day;
  if (to !== (p.takenTo ?? '') || (u.takenAt && to)) u.takenTo = to;
  const place = normalizePlace(d.place);
  if (place !== (p.place ?? '')) u.place = place;
  if (!sameList(d.tags, p.tags ?? [])) u.tags = [...d.tags];
  const caption: PartialLocalized = {};
  for (const l of LANGS) {
    const text = d.caption[l].trim();
    if (text) caption[l] = text;
  }
  if (LANGS.some((l) => (caption[l] ?? '') !== (p.caption?.[l] ?? ''))) u.caption = caption;
  return { update: Object.keys(u).length > 1 ? u : null };
}
