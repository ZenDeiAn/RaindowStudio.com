// Pure QR helpers (no DOM, no React) — unit-tested in qr.test.ts.
import qrcode from 'qrcode-generator';

export type Ecl = 'L' | 'M' | 'Q' | 'H';
export type ModuleStyle = 'square' | 'rounded' | 'dots';
export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

// ───────── Wi-Fi
/** Escape the characters that are special in the WIFI: payload: \ ; , : " */
export const escapeWifi = (s: string) => s.replace(/[\\;,:"]/g, (c) => `\\${c}`);

export interface WifiConfig {
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden: boolean;
}

/** "WIFI:T:WPA;S:<ssid>;P:<password>;H:false;;" — the format phone cameras understand. */
export function wifiString({ ssid, password, security, hidden }: WifiConfig): string {
  if (!ssid) return '';
  const pass = security === 'nopass' ? '' : `P:${escapeWifi(password)};`;
  return `WIFI:T:${security};S:${escapeWifi(ssid)};${pass}H:${hidden ? 'true' : 'false'};;`;
}

// ───────── colour / contrast (WCAG 2.x)
export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 … 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// ───────── QR matrix
/** Max payload bytes (byte mode, version 40) per error-correction level. */
export const MAX_BYTES: Record<Ecl, number> = { L: 2953, M: 2331, Q: 1663, H: 1273 };

export const utf8Bytes = (s: string) => new TextEncoder().encode(s);

/** Dark-module matrix for `text` (UTF-8, byte mode), or null if empty / too long for the level. */
export function buildMatrix(text: string, ecl: Ecl): boolean[][] | null {
  if (!text) return null;
  const bytes = utf8Bytes(text);
  if (bytes.length > MAX_BYTES[ecl]) return null;
  // qrcode-generator maps each UTF-16 unit to one byte (latin-1), so hand it the UTF-8 bytes as a binary string.
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  try {
    const qr = qrcode(0, ecl);
    qr.addData(bin, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
  } catch {
    return null;
  }
}

/** QR version (1–40) from the module count. */
export const versionOf = (moduleCount: number) => (moduleCount - 17) / 4;

const isFinder = (r: number, c: number, n: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

const f = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(3).replace(/0+$/, '').replace(/\.$/, ''));

/** Rounded rectangle as a closed sub-path. */
function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  return `M${f(x + r)} ${f(y)}H${f(x + w - r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}V${f(y + h - r)}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(r)}H${f(x + r)}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(-r)}V${f(y + r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}Z`;
}

/** Finder "eyes" as rounded rings + centres (drawn with fill-rule evenodd). */
function eyes(n: number, margin: number): string {
  const origins: [number, number][] = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ];
  return origins
    .map(([c, r]) => {
      const x = c + margin;
      const y = r + margin;
      return roundRect(x, y, 7, 7, 2) + roundRect(x + 1, y + 1, 5, 5, 1.4) + roundRect(x + 2, y + 2, 3, 3, 0.9);
    })
    .join('');
}

/**
 * SVG path data for the dark modules. One user unit = one module; the drawing is offset by `margin` modules,
 * so the full image is (n + 2·margin) units square. Render with fill-rule="evenodd".
 */
export function matrixToPath(matrix: boolean[][], margin: number, style: ModuleStyle): string {
  const n = matrix.length;
  const dark = (r: number, c: number) => r >= 0 && c >= 0 && r < n && c < n && matrix[r][c];
  const out: string[] = [];

  if (style === 'square') {
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        if (!matrix[r][c]) {
          c++;
          continue;
        }
        const start = c;
        while (c < n && matrix[r][c]) c++;
        out.push(`M${start + margin} ${r + margin}h${c - start}v1h${start - c}z`);
      }
    }
    return out.join('');
  }

  if (style === 'dots') {
    const rad = 0.42;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!matrix[r][c] || isFinder(r, c, n)) continue;
        const cx = c + margin + 0.5;
        const cy = r + margin + 0.5;
        out.push(`M${f(cx - rad)} ${f(cy)}a${rad} ${rad} 0 1 0 ${f(2 * rad)} 0a${rad} ${rad} 0 1 0 ${f(-2 * rad)} 0z`);
      }
    }
    return out.join('') + eyes(n, margin);
  }

  // rounded: round each corner whose two neighbouring sides are both light ("blobby" connected look)
  const k = 0.5;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!matrix[r][c]) continue;
      const up = dark(r - 1, c);
      const down = dark(r + 1, c);
      const left = dark(r, c - 1);
      const right = dark(r, c + 1);
      const tl = !up && !left ? k : 0;
      const tr = !up && !right ? k : 0;
      const br = !down && !right ? k : 0;
      const bl = !down && !left ? k : 0;
      const x = c + margin;
      const y = r + margin;
      let d = `M${f(x + tl)} ${y}H${f(x + 1 - tr)}`;
      if (tr) d += `a${k} ${k} 0 0 1 ${k} ${k}`;
      d += `V${f(y + 1 - br)}`;
      if (br) d += `a${k} ${k} 0 0 1 ${-k} ${k}`;
      d += `H${f(x + bl)}`;
      if (bl) d += `a${k} ${k} 0 0 1 ${-k} ${-k}`;
      d += `V${f(y + tl)}`;
      if (tl) d += `a${k} ${k} 0 0 1 ${k} ${-k}`;
      out.push(`${d}z`);
    }
  }
  return out.join('');
}
