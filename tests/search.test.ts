import { describe, expect, it } from 'vitest';
import { photoDocs, tokenize } from '../src/lib/search';

describe('tokenize', () => {
  it('splits latin words', () => {
    expect(tokenize('Trap It — Unity 6!')).toEqual(['trap', 'it', 'unity', '6']);
  });
  it('turns Korean and Chinese runs into bigrams so spaces are optional', () => {
    expect(tokenize('카페사진')).toEqual(['카페', '페사', '사진']);
    expect(tokenize('咖啡店')).toEqual(['咖啡', '啡店']);
    expect(tokenize('게임 개발')).toEqual(['게임', '개발']);
  });
  it('keeps single CJK characters and mixed text', () => {
    expect(tokenize('Unity로 만든 게임')).toEqual(['unity', '로', '만든', '게임']);
  });
});

describe('photoDocs', () => {
  it('indexes place, tags and captions of gallery photos', () => {
    const docs = photoDocs([{ id: 'p1', takenAt: '2026-12-03T18:51:03+09:00', place: 'Sangūbashi Station, Tokyo', tags: ['Tokyo', 'night'], caption: { ko: '야경' } }]);
    expect(docs).toHaveLength(3); // one per language, deduped by group at search time
    const ko = docs.find((d) => d.lang === 'ko')!;
    expect(ko).toMatchObject({ type: 'photo', title: '야경', href: '/gallery/p1', group: 'photo:p1', tags: 'Tokyo night Sangūbashi Station, Tokyo' });
    expect(ko.summary).toBe('Sangūbashi Station, Tokyo · 2026.12.03 · #Tokyo #night');
    const en = docs.find((d) => d.lang === 'en')!;
    expect(en.title).toBe('Sangūbashi Station, Tokyo');
    expect(en.text).toBe('야경');
  });
  it('falls back to tags, then the date, for the title', () => {
    expect(photoDocs([{ id: 'p', takenAt: '2026-01-02T00:00:00+09:00', tags: ['cafe'] }])[0].title).toBe('#cafe');
    expect(photoDocs([{ id: 'p', takenAt: '2026-01-02T00:00:00+09:00' }])[0].title).toBe('2026.01.02');
  });
});
