import { describe, expect, it } from 'vitest';
import { HAND_EDITABLE_KEYS, dateFromFileName, formatShutter, keepHandEdits, matchesFilters, photoId, slugKey, toHex, variantWidths } from '../scripts/media-lib';

describe('media-lib', () => {
  it('filters by extension, include and exclude globs', () => {
    expect(matchesFilters('Cafe (3).jpg', undefined, ['Cafe*'])).toBe(false);
    expect(matchesFilters('Image_1.jpg', undefined, ['Cafe*'])).toBe(true);
    expect(matchesFilters('Cafe.JPG', ['Cafe*'])).toBe(true);
    expect(matchesFilters('notes.txt')).toBe(false);
  });

  it('slugifies file names', () => {
    expect(slugKey('Cafe (3).jpg')).toBe('cafe-3');
    expect(slugKey('TrapItBanner.png')).toBe('trapitbanner');
    expect(slugKey('서울 야경.jpg')).toBe('서울-야경');
  });

  it('reads dates from common file-name patterns as KST', () => {
    expect(dateFromFileName('Image_20261203185027_39_12.jpg')).toBe('2026-12-03T18:50:27+09:00');
    expect(dateFromFileName('IMG_20250101_120000.jpg')).toBe('2025-01-01T12:00:00+09:00');
    expect(dateFromFileName('2025-01-01 12.00.00.jpg')).toBe('2025-01-01T12:00:00+09:00');
    expect(dateFromFileName('2025-05-06.jpg')).toBe('2025-05-06T12:00:00+09:00');
    expect(dateFromFileName('Cafe (3).jpg')).toBeNull();
    expect(dateFromFileName('IMG_20251399_999999.jpg')).toBeNull();
  });

  it('builds stable ids', () => {
    expect(photoId('2026-12-03T18:50:27+09:00', 'abcdef123456')).toBe('20261203-abcdef');
  });

  it('never upscales variants', () => {
    expect(variantWidths(4000, [480, 960, 1600])).toEqual([480, 960, 1600]);
    expect(variantWidths(1200, [480, 960, 1600])).toEqual([480, 960, 1200]);
    expect(variantWidths(300, [480, 960, 1600])).toEqual([300]);
  });

  it('formats exposure and colours', () => {
    expect(formatShutter(1 / 250)).toBe('1/250');
    expect(formatShutter(2)).toBe('2s');
    expect(formatShutter(0)).toBeUndefined();
    expect(toHex(255, 0, 300)).toBe('#ff00ff');
  });
});

describe('keepHandEdits (npm run photos -- --force)', () => {
  it('covers every field the Gallery editors write', () => {
    for (const k of ['caption', 'alt', 'featured', 'hidden', 'addedAt', 'takenAt', 'place', 'tags']) expect(HAND_EDITABLE_KEYS).toContain(k);
  });
  it('keeps place, tags, a hand-set date and the other hand-edited fields', () => {
    const prev = {
      takenAt: '2025-05-05T07:30:00+09:00', // edited by hand; EXIF says otherwise
      addedAt: '2026-01-01T00:00:00.000Z',
      place: 'Sangūbashi Station, Tokyo',
      tags: ['Tokyo', 'night'],
      caption: { ko: '안녕' },
      hidden: true,
      width: 1,
    };
    const next = { takenAt: '2026-12-03T18:51:03+09:00', addedAt: '2026-12-04T00:00:00.000Z', width: 2, color: '#fff' };
    expect(keepHandEdits(prev, next)).toEqual({
      takenAt: '2025-05-05T07:30:00+09:00',
      addedAt: '2026-01-01T00:00:00.000Z',
      place: 'Sangūbashi Station, Tokyo',
      tags: ['Tokyo', 'night'],
      caption: { ko: '안녕' },
      hidden: true,
      width: 2, // generated fields come from the new run
      color: '#fff',
    });
  });
  it('does not add fields the previous entry did not have', () => {
    expect(keepHandEdits({ takenAt: 'a' }, { takenAt: 'b', addedAt: 'c' })).toEqual({ takenAt: 'a', addedAt: 'c' });
  });
});
