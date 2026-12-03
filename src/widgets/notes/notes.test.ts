import { describe, expect, it } from 'vitest';
import { countStats, fileNameFor, noteSnippet, noteTitle, parseLegacy, sanitizeNotes, searchNotes, type Note } from './notes';

describe('noteTitle', () => {
  it('uses the first non-empty line', () => {
    expect(noteTitle('\n\n  Hello world  \nsecond')).toBe('Hello world');
    expect(noteTitle('')).toBe('');
    expect(noteTitle('   \n\t\n')).toBe('');
  });
  it('strips Markdown markers', () => {
    expect(noteTitle('## Plan for today ##')).toBe('Plan for today');
    expect(noteTitle('- [x] buy milk')).toBe('buy milk');
    expect(noteTitle('> quoted')).toBe('quoted');
    expect(noteTitle('1. first')).toBe('first');
    expect(noteTitle('#hashtag')).toBe('#hashtag');
  });
  it('truncates long titles', () => {
    expect(noteTitle('a'.repeat(100), 10)).toBe(`${'a'.repeat(9)}…`);
  });
  it('builds a snippet from the next line', () => {
    expect(noteSnippet('Title\n\n  body text\nmore')).toBe('body text');
    expect(noteSnippet('Only title')).toBe('');
  });
});

describe('countStats', () => {
  it('counts latin words and characters', () => {
    expect(countStats('Hello, world!  This is   fine.')).toEqual({ chars: 30, words: 5 });
    expect(countStats('')).toEqual({ chars: 0, words: 0 });
    expect(countStats('a\nb\r\nc')).toEqual({ chars: 3, words: 3 });
  });
  it('counts CJK ideographs and kana individually', () => {
    expect(countStats('今天天气很好').words).toBe(6);
    expect(countStats('我爱 React').words).toBe(3);
    expect(countStats('ひらがなカタカナ').words).toBe(8);
  });
  it('counts Korean by spaces', () => {
    expect(countStats('오늘 날씨가 좋네요').words).toBe(3);
    expect(countStats('오늘 날씨가 좋네요').chars).toBe(10);
  });
  it('ignores punctuation-only tokens and counts astral chars once', () => {
    expect(countStats('hi — there ...').words).toBe(2);
    expect(countStats('😀').chars).toBe(1);
  });
});

describe('search', () => {
  const notes: Note[] = [
    { id: 'a', body: 'Shopping list\nmilk eggs', updatedAt: 1 },
    { id: 'b', body: 'Trip to Seoul\nbook hotel', updatedAt: 3 },
    { id: 'c', body: '会议记录 Seoul office', updatedAt: 2 },
  ];
  it('sorts newest first with an empty query', () => {
    expect(searchNotes(notes, '  ').map((n) => n.id)).toEqual(['b', 'c', 'a']);
  });
  it('matches all terms case-insensitively', () => {
    expect(searchNotes(notes, 'seoul').map((n) => n.id)).toEqual(['b', 'c']);
    expect(searchNotes(notes, 'SEOUL hotel').map((n) => n.id)).toEqual(['b']);
    expect(searchNotes(notes, '会议').map((n) => n.id)).toEqual(['c']);
    expect(searchNotes(notes, 'nothing')).toEqual([]);
  });
});

describe('legacy + export', () => {
  it('imports the old plain-string notepad only when non-empty', () => {
    expect(parseLegacy('my old note\nline 2', 7)).toEqual([{ id: 'legacy-notepad', body: 'my old note\nline 2', updatedAt: 7 }]);
    expect(parseLegacy('   \n ', 7)).toEqual([]);
    expect(parseLegacy('"json \\"encoded\\""', 7)[0].body).toBe('json "encoded"');
  });
  it('makes safe file names', () => {
    expect(fileNameFor('# What: a/b?\nbody')).toBe('What a b.md');
    expect(fileNameFor('')).toBe('note.md');
    expect(fileNameFor('...')).toBe('note.md');
    expect(fileNameFor('회의 메모')).toBe('회의 메모.md');
  });
  it('sanitizes persisted data', () => {
    const out = sanitizeNotes([{ id: 'x', body: 'a', updatedAt: 1 }, { id: 'x', body: 'b' }, { body: 3 }, null]);
    expect(out).toHaveLength(2);
    expect(out[1].id).not.toBe('x');
    expect(out[1].updatedAt).toBe(0);
    expect(sanitizeNotes({})).toEqual([]);
  });
});
