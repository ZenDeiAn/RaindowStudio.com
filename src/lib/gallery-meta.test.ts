import { describe, expect, it } from 'vitest';
import { collectPlaces, collectTags, filterPhotos, fmtTakenAt, fromWallTime, isValidTakenAt, normalizePlace, normalizeTag, tagChips, toWallTime } from './gallery-meta';
import { orderPhotos } from './gallery-order';

const ph = (id: string, album: string, tags?: string[], place?: string) => ({ id, album, tags, place, takenAt: `2026-01-0${id.length}T10:00:00+09:00`, source: `${id}.jpg` });

describe('normalizeTag / normalizePlace', () => {
  it('trims, strips leading #, collapses whitespace', () => {
    expect(normalizeTag('  #Tokyo   trip ')).toBe('Tokyo trip');
    expect(normalizeTag('##도쿄')).toBe('도쿄');
    expect(normalizeTag('＃東京')).toBe('東京');
    expect(normalizeTag('   ')).toBe('');
    expect(normalizeTag('a\nb')).toBe('a b');
    expect(normalizeTag('x'.repeat(60))).toHaveLength(40);
  });
  it('keeps the place readable on one line', () => {
    expect(normalizePlace('  Sangūbashi Station,\n Tokyo ')).toBe('Sangūbashi Station, Tokyo');
    expect(normalizePlace('')).toBe('');
  });
});

describe('collectTags / collectPlaces', () => {
  const photos = [ph('a', 'daily', ['Tokyo', 'night']), ph('bb', 'daily', ['Tokyo']), ph('ccc', 'trip', ['cafe', 'Tokyo', 'Tokyo']), ph('dddd', 'trip')];
  it('counts each tag once per photo, most used first, then alphabetical', () => {
    expect(collectTags(photos)).toEqual([
      { tag: 'Tokyo', count: 3 },
      { tag: 'cafe', count: 1 },
      { tag: 'night', count: 1 },
    ]);
    expect(collectTags([])).toEqual([]);
  });
  it('lists places by use', () => {
    expect(collectPlaces([{ place: 'Seoul' }, { place: 'Tokyo' }, { place: 'Tokyo' }, {}])).toEqual(['Tokyo', 'Seoul']);
  });
});

describe('filterPhotos / tagChips', () => {
  const photos = [ph('a', 'daily', ['Tokyo']), ph('bb', 'trip', ['Tokyo', 'cafe']), ph('ccc', 'trip', ['cafe']), ph('dddd', 'daily')];
  const ids = (l: { id: string }[]) => l.map((p) => p.id);
  it('combines album and tag, keeping the given order', () => {
    expect(ids(filterPhotos(photos, {}))).toEqual(['a', 'bb', 'ccc', 'dddd']);
    expect(ids(filterPhotos(photos, { tag: 'Tokyo' }))).toEqual(['a', 'bb']);
    expect(ids(filterPhotos(photos, { album: 'trip', tag: 'Tokyo' }))).toEqual(['bb']);
    expect(ids(filterPhotos(photos, { album: 'daily', tag: 'cafe' }))).toEqual([]);
    expect(ids(filterPhotos(photos, { tag: 'tokyo' }))).toEqual([]); // exact match (the editor keeps one spelling)
  });
  it('respects a custom order and the hidden flag the way the Gallery page applies them', () => {
    const withHidden: (ReturnType<typeof ph> & { hidden?: boolean })[] = [...photos, { ...ph('eeeee', 'trip', ['Tokyo']), hidden: true }];
    const visible = orderPhotos(
      withHidden.filter((p) => !p.hidden),
      ['ccc', 'bb', 'a'],
    );
    expect(ids(filterPhotos(visible, { tag: 'Tokyo' }))).toEqual(['bb', 'a']);
    expect(ids(filterPhotos(visible, { tag: 'cafe' }))).toEqual(['ccc', 'bb']);
  });
  it('counts tag chips inside the album and keeps the selected tag visible', () => {
    expect(tagChips(photos, 'daily', null)).toEqual([{ tag: 'Tokyo', count: 1 }]);
    expect(tagChips(photos, 'daily', 'cafe')).toEqual([
      { tag: 'cafe', count: 0 },
      { tag: 'Tokyo', count: 1 },
    ]);
    expect(tagChips(photos, null, 'nope')[0]).toEqual({ tag: 'nope', count: 0 });
  });
});

describe('dates', () => {
  it('reads the wall time in the photo’s own offset', () => {
    expect(toWallTime('2026-12-03T18:51:03+09:00')).toEqual({ local: '2026-12-03T18:51', seconds: '03', offset: '+09:00' });
    expect(toWallTime('2026-12-03T18:51:03-05:00')).toEqual({ local: '2026-12-03T18:51', seconds: '03', offset: '-05:00' });
    // UTC (e.g. a file mtime) is shown in Korea time
    expect(toWallTime('2026-12-03T10:16:41.249Z')).toEqual({ local: '2026-12-03T19:16', seconds: '41', offset: '+09:00' });
    expect(toWallTime('2026-12-31T23:30:00')).toEqual({ local: '2026-12-31T23:30', seconds: '00', offset: '+09:00' });
    expect(toWallTime('nope')).toBeNull();
  });
  it('round-trips through the datetime-local value', () => {
    const w = toWallTime('2026-12-03T18:51:03+09:00')!;
    expect(fromWallTime(w.local, w.offset, w.seconds)).toBe('2026-12-03T18:51:03+09:00');
    expect(fromWallTime('2026-02-01T08:05')).toBe('2026-02-01T08:05:00+09:00');
    expect(fromWallTime('')).toBeNull();
    expect(fromWallTime('2026-02-30T08:05')).toBeNull();
  });
  it('validates ISO date-times with an offset', () => {
    expect(isValidTakenAt('2026-12-03T18:51:03+09:00')).toBe(true);
    expect(isValidTakenAt('2026-12-03T10:16:41.249Z')).toBe(true);
    expect(isValidTakenAt('2024-02-29T00:00:00Z')).toBe(true);
    expect(isValidTakenAt('2025-02-29T00:00:00Z')).toBe(false);
    expect(isValidTakenAt('2026-12-03T24:00:00+09:00')).toBe(false);
    expect(isValidTakenAt('2026-12-03T18:51:03')).toBe(false); // no offset
    expect(isValidTakenAt('2026-12-03')).toBe(false);
    expect(isValidTakenAt('2026-12-03T18:51:03+09:00<script>')).toBe(false);
  });
  it('formats in the photo’s time zone, not the viewer’s', () => {
    expect(fmtTakenAt('2026-12-03T18:51:03+09:00', 'en')).toBe('December 3, 2026 at 6:51 PM');
    expect(fmtTakenAt('2026-12-03T18:51:03+09:00', 'ko')).toContain('2026년 12월 3일');
  });
});
