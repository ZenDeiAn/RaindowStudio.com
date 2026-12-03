import { describe, expect, it } from 'vitest';
import { extractPalette, fitWithin, formatHsl, formatRgb, luminance, mulberry32, rgbToHex, rgbToHsl, sortSwatches, textOn, toCssVariables } from './kmeans';

/** Build RGBA data from [r, g, b, a, count] runs. */
function pixels(runs: Array<[number, number, number, number, number]>): Uint8ClampedArray {
  const total = runs.reduce((s, r) => s + r[4], 0);
  const out = new Uint8ClampedArray(total * 4);
  let o = 0;
  for (const [r, g, b, a, n] of runs) {
    for (let i = 0; i < n; i++) {
      out[o++] = r;
      out[o++] = g;
      out[o++] = b;
      out[o++] = a;
    }
  }
  return out;
}

/** Deterministic pseudo-photo: noisy blobs around a few base colours. */
function noisyImage(seed: number, size = 160 * 160) {
  const rnd = mulberry32(seed);
  const bases = [
    [220, 40, 40],
    [30, 120, 220],
    [240, 220, 60],
    [20, 20, 20],
    [250, 250, 250],
    [40, 180, 90],
  ];
  const data = new Uint8ClampedArray(size * 4);
  for (let i = 0; i < size; i++) {
    const b = bases[Math.floor(rnd() * bases.length)];
    for (let c = 0; c < 3; c++) data[i * 4 + c] = b[c] + Math.round((rnd() - 0.5) * 30);
    data[i * 4 + 3] = 255;
  }
  return data;
}

describe('extractPalette', () => {
  it('finds exact colours and shares of a two-colour image', () => {
    const data = pixels([
      [255, 0, 0, 255, 75],
      [0, 0, 255, 255, 25],
    ]);
    const p = extractPalette(data, 6);
    expect(p).toHaveLength(2); // fewer distinct colours than k
    expect(rgbToHex(p[0])).toBe('#ff0000');
    expect(p[0].share).toBeCloseTo(0.75);
    expect(rgbToHex(p[1])).toBe('#0000ff');
    expect(p[1].share).toBeCloseTo(0.25);
  });

  it('ignores fully transparent pixels', () => {
    const data = pixels([
      [0, 255, 0, 0, 500],
      [10, 20, 30, 255, 10],
    ]);
    const p = extractPalette(data, 4);
    expect(p).toHaveLength(1);
    expect(rgbToHex(p[0])).toBe('#0a141e');
    expect(p[0].share).toBe(1);
  });

  it('returns nothing for an empty or fully transparent image', () => {
    expect(extractPalette(new Uint8ClampedArray(0), 6)).toEqual([]);
    expect(extractPalette(pixels([[1, 2, 3, 0, 10]]), 6)).toEqual([]);
  });

  it('is deterministic and recovers the clusters of a noisy image', () => {
    const data = noisyImage(42);
    const a = extractPalette(data, 6);
    const b = extractPalette(data, 6);
    expect(a).toEqual(b);
    expect(a).toHaveLength(6);
    expect(a.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
    // every base colour has a centre within a small distance
    for (const [r, g, bl] of [
      [220, 40, 40],
      [30, 120, 220],
      [240, 220, 60],
      [20, 20, 20],
      [250, 250, 250],
      [40, 180, 90],
    ]) {
      const near = a.some((c) => Math.hypot(c.r - r, c.g - g, c.b - bl) < 20);
      expect(near).toBe(true);
    }
    // shares sorted descending
    for (let i = 1; i < a.length; i++) expect(a[i - 1].count).toBeGreaterThanOrEqual(a[i].count);
  });

  it('is fast enough for the main thread at 160×160', () => {
    const data = noisyImage(7);
    const t0 = performance.now();
    extractPalette(data, 8);
    expect(performance.now() - t0).toBeLessThan(250); // generous for CI; typically well under 50 ms
  });
});

describe('colour helpers', () => {
  it('formats hex / rgb / hsl', () => {
    expect(rgbToHex({ r: 255, g: 176, b: 32 })).toBe('#ffb020');
    expect(formatRgb({ r: 1, g: 2, b: 3 })).toBe('rgb(1, 2, 3)');
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(rgbToHsl({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 100, l: 50 });
    expect(rgbToHsl({ r: 128, g: 128, b: 128 })).toEqual({ h: 0, s: 0, l: 50 });
    expect(formatHsl({ r: 255, g: 176, b: 32 })).toBe('hsl(39, 100%, 56%)');
  });

  it('luminance, contrast text and sorting', () => {
    expect(luminance({ r: 0, g: 0, b: 0 })).toBe(0);
    expect(luminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1);
    expect(textOn({ r: 250, g: 250, b: 250 })).toBe('#000000');
    expect(textOn({ r: 20, g: 20, b: 60 })).toBe('#ffffff');
    const list = [
      { r: 0, g: 0, b: 0, count: 5, share: 0.5 },
      { r: 255, g: 255, b: 255, count: 2, share: 0.2 },
      { r: 128, g: 128, b: 128, count: 3, share: 0.3 },
    ];
    expect(sortSwatches(list, 'lightness').map(rgbToHex)).toEqual(['#ffffff', '#808080', '#000000']);
    expect(sortSwatches(list, 'share').map((c) => c.count)).toEqual([5, 3, 2]);
  });

  it('exports CSS variables', () => {
    expect(toCssVariables([{ r: 255, g: 0, b: 0, count: 1, share: 1 }])).toBe(':root {\n  --color-1: #ff0000;\n}\n');
  });

  it('fits sizes without upscaling', () => {
    expect(fitWithin(4000, 3000, 160)).toEqual({ w: 160, h: 120 });
    expect(fitWithin(100, 50, 160)).toEqual({ w: 100, h: 50 });
    expect(fitWithin(10, 5000, 160)).toEqual({ w: 1, h: 160 });
  });
});
