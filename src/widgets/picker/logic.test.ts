import { describe, expect, it } from 'vitest';
import { angleForIndex, drawLots, indexAtRotation, nextRotation, parseItems, parseSharedItems, pickIndex, rollDice, serializeItems, type RandomU32 } from './logic';

/** deterministic xorshift32 */
function seeded(seed = 0x9e3779b9): RandomU32 {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s;
  };
}

describe('pickIndex', () => {
  it('stays in range and covers every index', () => {
    const rand = seeded();
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const x = pickIndex(7, rand);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(7);
      seen.add(x);
    }
    expect(seen.size).toBe(7);
  });
  it('rejects values in the biased tail', () => {
    // limit for n=3 is 4294967295 - (2^32 % 3) → the max u32 must be rejected
    const values = [0xffffffff, 4];
    const rand = () => values.shift()!;
    expect(pickIndex(3, rand)).toBe(1);
  });
  it('works with the real crypto source and rejects bad n', () => {
    expect(pickIndex(1)).toBe(0);
    expect(pickIndex(10)).toBeLessThan(10);
    expect(() => pickIndex(0)).toThrow();
  });
});

describe('wheel angles', () => {
  it('puts segment centres under the top pointer', () => {
    expect(angleForIndex(0, 4)).toBe(315);
    expect(angleForIndex(1, 4)).toBe(225);
    expect(angleForIndex(3, 4)).toBe(45);
  });
  it('indexAtRotation inverts angleForIndex for all offsets', () => {
    for (const count of [2, 3, 5, 8, 24]) {
      for (let i = 0; i < count; i++) {
        for (const off of [0.05, 0.5, 0.95]) {
          expect(indexAtRotation(angleForIndex(i, count, off), count)).toBe(i);
        }
      }
    }
  });
  it('nextRotation moves forward by ≥ the given turns and lands on the target', () => {
    let rot = 0;
    const rand = seeded(42);
    for (let k = 0; k < 50; k++) {
      const count = 2 + pickIndex(23, rand);
      const index = pickIndex(count, rand);
      const next = nextRotation(rot, index, count, 5, 0.3);
      expect(next - rot).toBeGreaterThanOrEqual(5 * 360);
      expect(next - rot).toBeLessThan(6 * 360);
      expect(indexAtRotation(next, count)).toBe(index);
      rot = next;
    }
  });
});

describe('items', () => {
  it('parses one item per line', () => {
    expect(parseItems(' Pizza \n\n  Sushi\r\nRamen \n')).toEqual(['Pizza', 'Sushi', 'Ramen']);
    expect(parseItems('x'.repeat(100))[0]).toHaveLength(60);
  });
  it('round-trips through a URL query string', () => {
    const items = ['김치찌개', 'a & b', '50% off', 'pipe|item', 'C++', '라면 🍜'];
    const qs = `?items=${serializeItems(items)}&mode=wheel`;
    const got = parseSharedItems(new URLSearchParams(qs).get('items'));
    expect(got).toEqual(['김치찌개', 'a & b', '50% off', 'pipe/item', 'C++', '라면 🍜']);
  });
  it('round-trips when "|" was percent-encoded by a messenger', () => {
    const qs = `?items=${serializeItems(['a', 'b']).replace('|', '%7C')}`;
    expect(parseSharedItems(new URLSearchParams(qs).get('items'))).toEqual(['a', 'b']);
  });
  it('ignores missing / too-short shared lists and caps at 24', () => {
    expect(parseSharedItems(null)).toBeNull();
    expect(parseSharedItems('only')).toBeNull();
    expect(parseSharedItems(Array.from({ length: 30 }, (_, i) => `i${i}`).join('|'))).toHaveLength(24);
  });
});

describe('drawLots', () => {
  it('draws distinct items without replacement', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const got = drawLots(items, 3, seeded(7));
    expect(got).toHaveLength(3);
    expect(new Set(got).size).toBe(3);
    got.forEach((g) => expect(items).toContain(g));
    expect(items).toEqual(['a', 'b', 'c', 'd', 'e']); // not mutated
  });
  it('clamps n and returns a full permutation when n = length', () => {
    expect(drawLots(['a', 'b'], 9, seeded()).sort()).toEqual(['a', 'b']);
    expect(drawLots(['a', 'b'], 0)).toEqual([]);
  });
});

describe('rollDice', () => {
  it('returns n values between 1 and 6', () => {
    const r = rollDice(6, seeded(3));
    expect(r).toHaveLength(6);
    r.forEach((v) => expect(v >= 1 && v <= 6).toBe(true));
  });
});
