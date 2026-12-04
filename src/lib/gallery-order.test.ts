import { describe, expect, it } from 'vitest';
import { byDateDesc, sortPhotos } from './gallery-order';

type P = { id: string; takenAt: string; takenTo?: string; source: string };
const ph = (id: string, takenAt: string, takenTo?: string, source = `${id}.jpg`): P => ({ id, takenAt, takenTo, source });
const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe('sortPhotos (always newest first)', () => {
  it('sorts by day, newest first, for both ISO date-times and plain days', () => {
    const a = ph('a', '2026-01-01T10:00:00+09:00');
    const b = ph('b', '2026-02-01');
    const c = ph('c', '2026-03-01T10:00:00+09:00');
    expect(ids(sortPhotos([a, c, b]))).toEqual(['c', 'b', 'a']);
  });

  it('sorts a trip by its last day', () => {
    const trip = ph('trip', '2024-09-20', '2024-09-24');
    const mid = ph('mid', '2024-09-22');
    const after = ph('after', '2024-09-25');
    expect(ids(sortPhotos([mid, trip, after]))).toEqual(['after', 'trip', 'mid']);
  });

  it('uses the photo day in its own time zone', () => {
    // 2026-12-02T20:00Z is already Dec 3 in +09:00
    expect(ids(sortPhotos([ph('late', '2026-12-02T20:00:00Z'), ph('day', '2026-12-02')]))).toEqual(['late', 'day']);
  });

  it('breaks ties by source name, descending (numeric)', () => {
    expect(ids(sortPhotos([ph('x', '2026-01-01', undefined, 'img2.jpg'), ph('y', '2026-01-01', undefined, 'img10.jpg')]))).toEqual(['y', 'x']);
  });

  it('does not mutate the input', () => {
    const input = [ph('a', '2026-01-01'), ph('b', '2026-02-01')];
    sortPhotos(input);
    expect(ids(input)).toEqual(['a', 'b']);
    expect(byDateDesc(input[0], input[1])).toBeGreaterThan(0);
  });
});
