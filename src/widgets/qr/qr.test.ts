import { describe, expect, it } from 'vitest';
import { buildMatrix, contrastRatio, escapeWifi, matrixToPath, MAX_BYTES, parseHex, versionOf, wifiString } from './qr';

describe('wifiString', () => {
  it('builds the WIFI: payload', () => {
    expect(wifiString({ ssid: 'Home', password: 'secret', security: 'WPA', hidden: false })).toBe('WIFI:T:WPA;S:Home;P:secret;H:false;;');
    expect(wifiString({ ssid: 'Cafe', password: 'x', security: 'nopass', hidden: true })).toBe('WIFI:T:nopass;S:Cafe;H:true;;');
    expect(wifiString({ ssid: '', password: 'x', security: 'WPA', hidden: false })).toBe('');
  });
  it('escapes \\ ; , : "', () => {
    expect(escapeWifi('a\\b;c,d:e"f')).toBe('a\\\\b\\;c\\,d\\:e\\"f');
    expect(wifiString({ ssid: 'My;Net', password: 'p:a"ss', security: 'WEP', hidden: false })).toBe('WIFI:T:WEP;S:My\\;Net;P:p\\:a\\"ss;H:false;;');
  });
});

describe('contrastRatio', () => {
  it('matches WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#fff', '#fff')).toBe(1);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#22e6ff', '#07060c')).toBeGreaterThan(10);
    expect(contrastRatio('#b6ff3b', '#ffffff')).toBeLessThan(3);
  });
  it('parses short and long hex', () => {
    expect(parseHex('#0af')).toEqual([0, 170, 255]);
    expect(parseHex('ff2bd6')).toEqual([255, 43, 214]);
    expect(parseHex('nope')).toBeNull();
  });
});

describe('buildMatrix', () => {
  it('makes a square matrix of the right version', () => {
    const m = buildMatrix('hello', 'M')!;
    expect(m).toHaveLength(21);
    expect(versionOf(m.length)).toBe(1);
    m.forEach((row) => expect(row).toHaveLength(21));
    // finder pattern corner + its inner light ring
    expect(m[0][0]).toBe(true);
    expect(m[1][1]).toBe(false);
    expect(m[3][3]).toBe(true);
  });
  it('handles UTF-8 (Hangul, CJK, emoji)', () => {
    const m = buildMatrix('안녕하세요 你好 🌈 https://example.com', 'H');
    expect(m).not.toBeNull();
    expect(m!.length).toBeGreaterThan(21);
  });
  it('grows with higher error correction', () => {
    const text = 'https://example.com/some/long/path?with=query&and=more';
    expect(buildMatrix(text, 'H')!.length).toBeGreaterThan(buildMatrix(text, 'L')!.length);
  });
  it('returns null when empty or too long for the level', () => {
    expect(buildMatrix('', 'M')).toBeNull();
    expect(buildMatrix('a'.repeat(MAX_BYTES.H + 1), 'H')).toBeNull();
    expect(buildMatrix('a'.repeat(MAX_BYTES.H), 'H')).not.toBeNull();
  });
});

describe('matrixToPath', () => {
  const m = [
    [true, true, false],
    [false, true, false],
    [false, false, true],
  ];
  it('square: merges horizontal runs and applies the margin', () => {
    expect(matrixToPath(m, 0, 'square')).toBe('M0 0h2v1h-2zM1 1h1v1h-1zM2 2h1v1h-1z');
    expect(matrixToPath([[true]], 4, 'square')).toBe('M4 4h1v1h-1z');
  });
  it('rounded: an isolated module gets four arcs, connected sides stay straight', () => {
    expect(matrixToPath([[true]], 0, 'rounded').match(/a/g)).toHaveLength(4);
    const two = matrixToPath([[true, true], [false, false]], 0, 'rounded').split('z').filter(Boolean);
    expect(two).toHaveLength(2);
    two.forEach((p) => expect(p.match(/a/g)).toHaveLength(2));
  });
  it('dots: draws data modules as circles and finders as rounded eyes', () => {
    const qr = buildMatrix('dots', 'L')!;
    const d = matrixToPath(qr, 4, 'dots');
    const dataModules = qr.flat().filter(Boolean).length - 3 * 33; // each finder has 33 dark modules
    const circles = (d.match(/a0\.42 0\.42/g) ?? []).length / 2;
    expect(circles).toBe(dataModules);
    expect(d).toContain('M6 4H9'); // top-left eye outer ring starts at margin + radius
  });
});
