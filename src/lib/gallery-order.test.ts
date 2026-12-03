import { describe, expect, it } from 'vitest';
import { hasCustomOrder, orderPhotos } from './gallery-order';

const ph = (id: string, takenAt: string, source = `${id}.jpg`) => ({ id, takenAt, source });
const ids = (list: { id: string }[]) => list.map((p) => p.id);

const a = ph('a', '2026-01-01T10:00:00+09:00');
const b = ph('b', '2026-02-01T10:00:00+09:00');
const c = ph('c', '2026-03-01T10:00:00+09:00');
const d = ph('d', '2026-04-01T10:00:00+09:00');

describe('orderPhotos', () => {
  it('sorts newest first when there is no order', () => {
    expect(ids(orderPhotos([a, c, b]))).toEqual(['c', 'b', 'a']);
    expect(ids(orderPhotos([a, c, b], []))).toEqual(['c', 'b', 'a']);
    expect(ids(orderPhotos([a, c, b], null))).toEqual(['c', 'b', 'a']);
  });

  it('breaks takenAt ties by source name, descending (numeric)', () => {
    const t = '2026-01-01T00:00:00Z';
    expect(ids(orderPhotos([ph('x', t, 'img2.jpg'), ph('y', t, 'img10.jpg')]))).toEqual(['y', 'x']);
  });

  it('follows the custom order', () => {
    expect(ids(orderPhotos([a, b, c], ['a', 'c', 'b']))).toEqual(['a', 'c', 'b']);
  });

  it('skips unknown and duplicate ids', () => {
    expect(ids(orderPhotos([a, b, c], ['zzz', 'b', 'a', 'b', 'c']))).toEqual(['b', 'a', 'c']);
  });

  it('puts unlisted photos first, newest first', () => {
    expect(ids(orderPhotos([a, b, c, d], ['a', 'b']))).toEqual(['d', 'c', 'a', 'b']);
  });

  it('does not mutate the input', () => {
    const input = [a, b, c];
    orderPhotos(input);
    orderPhotos(input, ['c', 'a']);
    expect(ids(input)).toEqual(['a', 'b', 'c']);
  });

  it('handles an empty photo list', () => {
    expect(orderPhotos([], ['a'])).toEqual([]);
  });
});

describe('hasCustomOrder', () => {
  it('is true only for a non-empty order', () => {
    expect(hasCustomOrder(undefined)).toBe(false);
    expect(hasCustomOrder([])).toBe(false);
    expect(hasCustomOrder(['a'])).toBe(true);
  });
});
