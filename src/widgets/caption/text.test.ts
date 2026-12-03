import { describe, expect, it } from 'vitest';
import {
  appendHashtags,
  BRAILLE_BLANK,
  countGraphemes,
  countLines,
  extractHashtags,
  extractMentions,
  prepareForInstagram,
  removeHashtag,
  summarizeHashtags,
} from './text';

describe('countGraphemes', () => {
  it('counts user-perceived characters', () => {
    expect(countGraphemes('')).toBe(0);
    expect(countGraphemes('abc')).toBe(3);
    expect(countGraphemes('안녕하세요')).toBe(5);
    expect(countGraphemes('你好')).toBe(2);
    expect(countGraphemes('👍🏽')).toBe(1);
    expect(countGraphemes('👨‍👩‍👧‍👦!')).toBe(2);
    expect(countGraphemes('🇰🇷')).toBe(1);
  });
});

describe('extractHashtags', () => {
  it('finds latin, Hangul and CJK tags', () => {
    expect(extractHashtags('Sunset #seoul #서울 #风景 #photo_daily')).toEqual(['#seoul', '#서울', '#风景', '#photo_daily']);
  });
  it('handles adjacent tags and punctuation', () => {
    expect(extractHashtags('#a#b, #c!')).toEqual(['#a', '#c']);
    expect(extractHashtags('(#tag)')).toEqual(['#tag']);
  });
  it('ignores URL fragments, entities, pure numbers and words with # inside', () => {
    expect(extractHashtags('https://x.com/#anchor &#123; #2024 c#sharp')).toEqual([]);
  });
  it('keeps duplicates in order', () => {
    expect(extractHashtags('#A #b #a')).toEqual(['#A', '#b', '#a']);
  });
});

describe('summarizeHashtags', () => {
  it('groups case-insensitively', () => {
    expect(summarizeHashtags(['#A', '#b', '#a'])).toEqual([
      { tag: '#A', count: 2 },
      { tag: '#b', count: 1 },
    ]);
  });
});

describe('extractMentions', () => {
  it('finds usernames but not emails', () => {
    expect(extractMentions('with @deian.zen and @friend_1. mail me@example.com')).toEqual(['@deian.zen', '@friend_1']);
  });
});

describe('countLines', () => {
  it('counts lines incl. empty ones', () => {
    expect(countLines('')).toBe(0);
    expect(countLines('a')).toBe(1);
    expect(countLines('a\n\nb')).toBe(3);
    expect(countLines('a\r\nb')).toBe(2);
  });
});

describe('prepareForInstagram', () => {
  it('replaces empty lines with a braille blank', () => {
    expect(prepareForInstagram('a\n\nb')).toBe(`a\n${BRAILLE_BLANK}\nb`);
    expect(prepareForInstagram('a\n   \n\nb')).toBe(`a\n${BRAILLE_BLANK}\n${BRAILLE_BLANK}\nb`);
  });
  it('trims trailing spaces and blank lines at the edges, normalizes CRLF', () => {
    expect(prepareForInstagram('\n\nhi  \r\n\r\nthere\n\n')).toBe(`hi\n${BRAILLE_BLANK}\nthere`);
  });
  it('leaves text without blank lines alone', () => {
    expect(prepareForInstagram('one\ntwo')).toBe('one\ntwo');
  });
  it('is idempotent', () => {
    const once = prepareForInstagram('a\n\nb');
    expect(prepareForInstagram(once)).toBe(once);
  });
});

describe('removeHashtag', () => {
  it('removes whole tags only, case-insensitively', () => {
    expect(removeHashtag('cute #cat #cats #Cat', '#cat')).toBe('cute #cats');
  });
  it('drops lines emptied by the removal but keeps intentional blank lines', () => {
    expect(removeHashtag('hello\n\n#a\n#b #c', '#a')).toBe('hello\n\n#b #c');
  });
});

describe('appendHashtags', () => {
  it('adds a blank line before the set', () => {
    expect(appendHashtags('Hello', ['#a', 'b'])).toBe('Hello\n\n#a #b');
  });
  it('extends a trailing hashtag line and skips existing tags', () => {
    expect(appendHashtags('Hi\n\n#a #b', ['#A', '#c'])).toBe('Hi\n\n#a #b #c');
  });
  it('works on empty text and no-ops when nothing is new', () => {
    expect(appendHashtags('', ['#x'])).toBe('#x');
    expect(appendHashtags('#x', ['#X'])).toBe('#x');
  });
});
