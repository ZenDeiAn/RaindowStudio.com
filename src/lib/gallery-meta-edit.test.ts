import { describe, expect, it } from 'vitest';
import { addTags, applyMetaUpdates, canonicalTag, draftUpdate, removeTag, toDraft, validateMetaBody } from './gallery-meta-edit';
import type { MediaManifest, Photo } from './types';

const photo = (id: string, extra: Partial<Photo> = {}): Photo => ({
  id,
  hash: `h${id}`,
  key: id,
  source: `${id}.jpg`,
  album: 'daily',
  width: 10,
  height: 10,
  takenAt: '2026-12-03T18:51:03+09:00',
  addedAt: '2026-12-03T10:16:41.249Z',
  srcset: [{ w: 10, src: `/media/gallery/${id}-10.webp` }],
  lqip: 'data:',
  color: '#000000',
  ...extra,
});
const known = new Set(['a', 'b']);

describe('validateMetaBody', () => {
  it('accepts and normalizes valid updates', () => {
    const r = validateMetaBody(
      { updates: [{ id: 'a', takenAt: '2026-01-02T03:04:00+09:00', place: '  Tokyo  ', tags: [' #Tokyo', 'tokyo', '', 'night'], caption: { ko: ' 안녕 ', en: '' } }] },
      known,
    );
    expect(r).toEqual({ ok: true, updates: [{ id: 'a', takenAt: '2026-01-02T03:04:00+09:00', place: 'Tokyo', tags: ['Tokyo', 'night'], caption: { ko: '안녕' } }] });
  });
  it('accepts an empty update list', () => {
    expect(validateMetaBody({ updates: [] }, known)).toEqual({ ok: true, updates: [] });
  });
  it.each([
    [null, '"updates" must be an array'],
    [{ updates: 'x' }, '"updates" must be an array'],
    [{ updates: [1] }, 'must be an object'],
    [{ updates: [{ id: 'zzz' }] }, 'unknown photo id'],
    [{ updates: [{ id: 'a' }, { id: 'a' }] }, 'duplicate photo id'],
    [{ updates: [{ id: 'a', hidden: true }] }, 'not editable here: hidden'],
    [{ updates: [{ id: 'a', srcset: [] }] }, 'not editable here: srcset'],
    [{ updates: [{ id: 'a', takenAt: '2026-02-30' }] }, '"takenAt"'],
    [{ updates: [{ id: 'a', takenAt: 5 }] }, '"takenAt"'],
    [{ updates: [{ id: 'a', place: 5 }] }, '"place" must be a string'],
    [{ updates: [{ id: 'a', place: 'x'.repeat(200) }] }, 'longer than'],
    [{ updates: [{ id: 'a', tags: 'Tokyo' }] }, '"tags" must be an array of strings'],
    [{ updates: [{ id: 'a', tags: [1] }] }, '"tags" must be an array of strings'],
    [{ updates: [{ id: 'a', tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }] }, 'more than 30 tags'],
    [{ updates: [{ id: 'a', caption: 'hi' }] }, '"caption" must be an object'],
    [{ updates: [{ id: 'a', caption: { fr: 'salut' } }] }, 'caption language'],
    [{ updates: [{ id: 'a', caption: { ko: 1 } }] }, 'caption.ko must be a string'],
    [{ updates: [{ id: 'a', caption: { ko: 'x'.repeat(501) } }] }, 'caption.ko is longer'],
  ])('rejects %j', (body, msg) => {
    const r = validateMetaBody(body, known);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(msg);
  });
});

describe('applyMetaUpdates', () => {
  const manifest = (): MediaManifest => ({
    collection: 'gallery',
    updatedAt: 'u',
    photos: [photo('a', { caption: { ko: '원래' }, alt: { ko: 'alt' }, featured: true }), photo('b', { place: 'Seoul', tags: ['x'] })],
  });

  it('sets only the edited fields and leaves everything else alone', () => {
    const m = manifest();
    const before = structuredClone(m);
    const n = applyMetaUpdates(m, [{ id: 'a', place: 'Tokyo', tags: ['Tokyo'], takenAt: '2026-01-01T00:00:00+09:00' }]);
    expect(n).toBe(1);
    expect(m.photos[0]).toEqual({ ...before.photos[0], place: 'Tokyo', tags: ['Tokyo'], takenAt: '2026-01-01T00:00:00+09:00' });
    expect(m.photos[1]).toEqual(before.photos[1]);
    expect(m.updatedAt).toBe('u');
  });

  it('removes fields set to empty', () => {
    const m = manifest();
    expect(applyMetaUpdates(m, [{ id: 'b', place: '', tags: [] }, { id: 'a', caption: {} }])).toBe(2);
    expect('place' in m.photos[1]).toBe(false);
    expect('tags' in m.photos[1]).toBe(false);
    expect('caption' in m.photos[0]).toBe(false);
    expect(m.photos[0].alt).toEqual({ ko: 'alt' });
  });

  it('counts no change when values are the same', () => {
    const m = manifest();
    expect(applyMetaUpdates(m, [{ id: 'b', place: 'Seoul', tags: ['x'] }])).toBe(0);
    expect(JSON.stringify(m)).toBe(JSON.stringify(manifest()));
  });
});

describe('tag entry', () => {
  it('adds comma-separated tags, reusing existing spellings and skipping duplicates', () => {
    expect(addTags([], 'tokyo, night ,  #cafe', ['Tokyo'])).toEqual(['Tokyo', 'night', 'cafe']);
    expect(addTags(['Tokyo'], 'TOKYO')).toEqual(['Tokyo']);
    expect(addTags(['a'], ' , ')).toEqual(['a']);
    expect(addTags([], '도쿄，야경、카페')).toEqual(['도쿄', '야경', '카페']);
  });
  it('canonicalizes and removes', () => {
    expect(canonicalTag(' #tokyo ', ['Tokyo'])).toBe('Tokyo');
    expect(canonicalTag('Osaka', ['Tokyo'])).toBe('Osaka');
    expect(removeTag(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('drafts', () => {
  const p = photo('a', { place: 'Seoul', tags: ['x'], caption: { ko: '안녕' } });

  it('builds no update for an untouched form, even for a UTC date', () => {
    expect(draftUpdate(p, toDraft(p))).toEqual({ update: null });
    const utc = photo('b', { takenAt: '2026-12-03T10:16:41.249Z' });
    expect(toDraft(utc).day).toBe('2026-12-03');
    expect(draftUpdate(utc, toDraft(utc))).toEqual({ update: null });
  });

  it('includes only the changed fields', () => {
    const d = toDraft(p);
    expect(draftUpdate(p, { ...d, place: '  Tokyo ' }).update).toEqual({ id: 'a', place: 'Tokyo' });
    expect(draftUpdate(p, { ...d, tags: ['x', 'y'] }).update).toEqual({ id: 'a', tags: ['x', 'y'] });
    expect(draftUpdate(p, { ...d, caption: { ...d.caption, en: 'Hi ' } }).update).toEqual({ id: 'a', caption: { ko: '안녕', en: 'Hi' } });
  });

  it('stores a changed date as a plain day, with an optional last day', () => {
    const d = toDraft(p);
    expect(draftUpdate(p, { ...d, day: '2025-05-05' }).update).toEqual({ id: 'a', takenAt: '2025-05-05' });
    expect(draftUpdate(p, { ...d, day: '2024-09-20', to: '2024-09-24' }).update).toEqual({ id: 'a', takenAt: '2024-09-20', takenTo: '2024-09-24' });
    expect(draftUpdate(p, { ...d, day: '' })).toEqual({ update: null, error: 'Enter a valid date' });
    expect(draftUpdate(p, { ...d, day: '2024-09-24', to: '2024-09-20' }).error).toBe('The end date is before the start date');
  });

  it('treats a last day equal to the first day as a single day, and can remove a range', () => {
    const trip = photo('t', { takenAt: '2024-09-20', takenTo: '2024-09-24' });
    const d = toDraft(trip);
    expect(d).toMatchObject({ day: '2024-09-20', to: '2024-09-24' });
    expect(draftUpdate(trip, { ...d, to: '' }).update).toEqual({ id: 't', takenTo: '' });
    expect(draftUpdate(trip, { ...d, to: '2024-09-20' }).update).toEqual({ id: 't', takenTo: '' });
    const m: MediaManifest = { collection: 'gallery', updatedAt: '', photos: [structuredClone(trip)] };
    applyMetaUpdates(m, [{ id: 't', takenTo: '' }]);
    expect(m.photos[0]).not.toHaveProperty('takenTo');
  });

  it('produces updates the endpoint accepts', () => {
    const d = toDraft(p);
    const { update } = draftUpdate(p, { ...d, day: '2025-05-05', to: '2025-05-07', place: '', tags: [], caption: { ko: '', en: '', zh: '' } });
    const r = validateMetaBody({ updates: [update] }, new Set(['a']));
    expect(r.ok).toBe(true);
    const m: MediaManifest = { collection: 'gallery', updatedAt: '', photos: [structuredClone(p)] };
    if (r.ok) applyMetaUpdates(m, r.updates);
    expect(m.photos[0]).not.toHaveProperty('place');
    expect(m.photos[0]).not.toHaveProperty('tags');
    expect(m.photos[0]).not.toHaveProperty('caption');
    expect(m.photos[0].takenAt).toBe('2025-05-05');
    expect(m.photos[0].takenTo).toBe('2025-05-07');
  });
});
