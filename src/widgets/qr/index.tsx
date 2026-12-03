// Neon QR: text/URL or Wi-Fi → QR code drawn as inline SVG from the module matrix; export SVG/PNG.
import { useId, useMemo, useRef, useState } from 'react';
import { Copy, Download, Eye, EyeOff, ImageDown } from 'lucide-react';
import type { WidgetProps } from '../registry';
import { usePersistentState } from '../shared/storage';
import { copyText, downloadBlob, pickStrings, useToast } from '../shared/utils';
import { buildMatrix, contrastRatio, matrixToPath, MAX_BYTES, relativeLuminance, utf8Bytes, versionOf, wifiString, type Ecl, type ModuleStyle, type WifiSecurity } from './qr';

const ID = 'qr';
const ECLS: Ecl[] = ['L', 'M', 'Q', 'H'];
const ECL_PCT: Record<Ecl, number> = { L: 7, M: 15, Q: 25, H: 30 };
const STYLES: ModuleStyle[] = ['square', 'rounded', 'dots'];
const BGS = ['dark', 'white', 'transparent'] as const;
type Bg = (typeof BGS)[number];
const BG_HEX: Record<Exclude<Bg, 'transparent'>, string> = { dark: '#07060c', white: '#ffffff' };
const GRADIENT = 'gradient';
const GRAD_STOPS = ['#ff2bd6', '#22e6ff'] as const;
const SWATCHES = [
  { id: '#22e6ff', key: 'cyan' },
  { id: '#ff2bd6', key: 'magenta' },
  { id: '#b6ff3b', key: 'lime' },
  { id: '#ffffff', key: 'white' },
  { id: '#000000', key: 'black' },
  { id: GRADIENT, key: 'gradient' },
] as const;
const EXPORT_PX = 1024;

const STRINGS = {
  ko: {
    source: '내용',
    text: '텍스트·링크',
    wifi: 'Wi-Fi',
    textLabel: '텍스트 또는 URL',
    textPh: 'https://raindowstudio.com',
    ssid: '네트워크 이름 (SSID)',
    password: '비밀번호',
    showPw: '비밀번호 보기',
    hidePw: '비밀번호 숨기기',
    security: '보안',
    none: '없음',
    hidden: '숨겨진 네트워크',
    pwNote: '비밀번호는 이 기기에도 저장하지 않아요.',
    ecl: '오류 복원 수준',
    eclHint: (l: Ecl, p: number) => `${l}: 코드가 약 ${p}% 가려져도 읽혀요`,
    color: '색상',
    colors: { cyan: '시안', magenta: '마젠타', lime: '라임', white: '흰색', black: '검정', gradient: '네온 그라데이션' },
    custom: '직접 고르기',
    bg: '배경',
    bgs: { dark: '어둡게', white: '흰색', transparent: '투명' },
    style: '모듈 모양',
    styles: { square: '사각', rounded: '둥글게', dots: '점' },
    margin: '여백 (모듈)',
    marginLow: '스캐너를 위해 여백은 4 정도가 좋아요.',
    preview: 'QR 코드 미리보기',
    empty: '내용을 입력하면 QR 코드가 나타나요.',
    png: 'PNG 저장',
    svg: 'SVG 저장',
    copySvg: 'SVG 복사',
    copied: 'SVG를 복사했어요!',
    copyFail: '복사에 실패했어요',
    pngFail: 'PNG를 만들지 못했어요',
    tooLong: (n: number, max: number, l: Ecl) => `너무 길어요: ${n}바이트 (수준 ${l} 최대 ${max}). 줄이거나 낮은 수준을 고르세요.`,
    lowContrast: (r: string) => `대비가 낮아요 (${r}:1). 3:1 이상이 아니면 스캐너가 못 읽을 수 있어요.`,
    inverted: '밝은 코드에 어두운 배경(반전)은 일부 오래된 스캐너 앱이 못 읽어요.',
    transparentNote: '투명 배경: 놓일 곳의 색과 대비가 충분한지 확인하세요.',
    dense: '코드가 촘촘해요. 크게 인쇄하거나 내용을 줄이세요.',
    info: (v: number, n: number, b: number) => `버전 ${v} · ${n}×${n} · ${b}바이트`,
  },
  en: {
    source: 'Content',
    text: 'Text / link',
    wifi: 'Wi-Fi',
    textLabel: 'Text or URL',
    textPh: 'https://raindowstudio.com',
    ssid: 'Network name (SSID)',
    password: 'Password',
    showPw: 'Show password',
    hidePw: 'Hide password',
    security: 'Security',
    none: 'None',
    hidden: 'Hidden network',
    pwNote: 'The password is not saved, not even on this device.',
    ecl: 'Error correction',
    eclHint: (l: Ecl, p: number) => `${l}: still reads with ~${p}% of the code covered`,
    color: 'Colour',
    colors: { cyan: 'Cyan', magenta: 'Magenta', lime: 'Lime', white: 'White', black: 'Black', gradient: 'Neon gradient' },
    custom: 'Custom',
    bg: 'Background',
    bgs: { dark: 'Dark', white: 'White', transparent: 'Transparent' },
    style: 'Module style',
    styles: { square: 'Square', rounded: 'Rounded', dots: 'Dots' },
    margin: 'Margin (modules)',
    marginLow: 'Scanners like a quiet zone of about 4 modules.',
    preview: 'QR code preview',
    empty: 'Type something to see the QR code.',
    png: 'Download PNG',
    svg: 'Download SVG',
    copySvg: 'Copy SVG',
    copied: 'SVG copied!',
    copyFail: 'Copy failed',
    pngFail: 'Could not create the PNG',
    tooLong: (n: number, max: number, l: Ecl) => `Too long: ${n} bytes (level ${l} holds ${max}). Shorten it or pick a lower level.`,
    lowContrast: (r: string) => `Low contrast (${r}:1). Below 3:1 many scanners will fail.`,
    inverted: 'Light code on a dark background (inverted) can’t be read by some older scanner apps.',
    transparentNote: 'Transparent background: make sure it contrasts with wherever you place it.',
    dense: 'This code is dense — print it large or shorten the content.',
    info: (v: number, n: number, b: number) => `Version ${v} · ${n}×${n} · ${b} bytes`,
  },
  zh: {
    source: '内容',
    text: '文字 / 链接',
    wifi: 'Wi-Fi',
    textLabel: '文字或网址',
    textPh: 'https://raindowstudio.com',
    ssid: '网络名称 (SSID)',
    password: '密码',
    showPw: '显示密码',
    hidePw: '隐藏密码',
    security: '加密方式',
    none: '无',
    hidden: '隐藏网络',
    pwNote: '密码不会被保存，连本机也不存。',
    ecl: '容错等级',
    eclHint: (l: Ecl, p: number) => `${l}：遮挡约 ${p}% 仍可识别`,
    color: '颜色',
    colors: { cyan: '青色', magenta: '品红', lime: '荧光绿', white: '白色', black: '黑色', gradient: '霓虹渐变' },
    custom: '自定义',
    bg: '背景',
    bgs: { dark: '深色', white: '白色', transparent: '透明' },
    style: '码点样式',
    styles: { square: '方块', rounded: '圆角', dots: '圆点' },
    margin: '边距（模块）',
    marginLow: '扫码器一般需要约 4 个模块的留白。',
    preview: '二维码预览',
    empty: '输入内容后会显示二维码。',
    png: '下载 PNG',
    svg: '下载 SVG',
    copySvg: '复制 SVG',
    copied: '已复制 SVG！',
    copyFail: '复制失败',
    pngFail: '无法生成 PNG',
    tooLong: (n: number, max: number, l: Ecl) => `内容太长：${n} 字节（等级 ${l} 最多 ${max}）。请缩短或选择更低的等级。`,
    lowContrast: (r: string) => `对比度太低（${r}:1）。低于 3:1 很多扫码器读不出来。`,
    inverted: '深色背景上的浅色码（反色）部分旧扫码应用无法识别。',
    transparentNote: '透明背景：请确认放置处的颜色与码有足够对比。',
    dense: '码点很密，请印大一些或缩短内容。',
    info: (v: number, n: number, b: number) => `版本 ${v} · ${n}×${n} · ${b} 字节`,
  },
};

interface Options {
  ecl: Ecl;
  fg: string; // #rrggbb or 'gradient'
  bg: Bg;
  style: ModuleStyle;
  margin: number;
}
const DEFAULT_OPTS: Options = { ecl: 'M', fg: '#22e6ff', bg: 'dark', style: 'rounded', margin: 4 };

interface WifiSaved {
  ssid: string;
  security: WifiSecurity;
  hidden: boolean;
}

function serialize(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(EXPORT_PX));
  clone.setAttribute('height', String(EXPORT_PX));
  clone.removeAttribute('class');
  clone.removeAttribute('style');
  clone.removeAttribute('aria-labelledby');
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
}

async function svgToPng(svgText: string, size: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('svg load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('no 2d context');
    g.drawImage(img, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function Qr({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const uid = useId();
  const gradId = `qrg${uid.replace(/[^a-zA-Z0-9]/g, '')}`;
  const svgRef = useRef<SVGSVGElement>(null);
  const [toast, showToast] = useToast();

  const [source, setSource] = usePersistentState<'text' | 'wifi'>(ID, 'source', 'text');
  const [text, setText] = usePersistentState<string>(ID, 'text', 'https://raindowstudio.com', { debounceMs: 400 });
  const [wifi, setWifi] = usePersistentState<WifiSaved>(ID, 'wifi', { ssid: '', security: 'WPA', hidden: false });
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [opts, setOpts] = usePersistentState<Options>(ID, 'opts', DEFAULT_OPTS);
  const o: Options = { ...DEFAULT_OPTS, ...opts };
  const set = <K extends keyof Options>(k: K, v: Options[K]) => setOpts({ ...o, [k]: v });

  const content = source === 'text' ? text : wifiString({ ...wifi, password });
  const bytes = useMemo(() => utf8Bytes(content).length, [content]);
  const matrix = useMemo(() => buildMatrix(content, o.ecl), [content, o.ecl]);
  const path = useMemo(() => (matrix ? matrixToPath(matrix, o.margin, o.style) : ''), [matrix, o.margin, o.style]);
  const size = matrix ? matrix.length + o.margin * 2 : 0;
  const tooLong = bytes > MAX_BYTES[o.ecl];

  const gradient = o.fg === GRADIENT;
  const fgList = gradient ? [...GRAD_STOPS] : [o.fg];
  const bgHex = o.bg === 'transparent' ? null : BG_HEX[o.bg];
  const ratio = bgHex ? Math.min(...fgList.map((c) => contrastRatio(c, bgHex))) : null;
  const inverted = bgHex ? Math.max(...fgList.map(relativeLuminance)) > relativeLuminance(bgHex) : false;
  const glowColor = gradient ? GRAD_STOPS[0] : o.fg;

  const onPng = async () => {
    if (!svgRef.current) return;
    try {
      downloadBlob(await svgToPng(serialize(svgRef.current), EXPORT_PX), 'neon-qr.png');
    } catch {
      showToast(t.pngFail);
    }
  };
  const onSvg = () => {
    if (svgRef.current) downloadBlob(new Blob([serialize(svgRef.current)], { type: 'image/svg+xml' }), 'neon-qr.svg');
  };
  const onCopy = async () => {
    if (svgRef.current) showToast((await copyText(serialize(svgRef.current))) ? t.copied : t.copyFail);
  };

  const warnings: string[] = [];
  if (tooLong) warnings.push(t.tooLong(bytes, MAX_BYTES[o.ecl], o.ecl));
  if (ratio !== null && ratio < 3) warnings.push(t.lowContrast(ratio.toFixed(1)));
  const notes: string[] = [];
  if (!bgHex) notes.push(t.transparentNote);
  else if (inverted && (ratio ?? 0) >= 3) notes.push(t.inverted);
  if (matrix && versionOf(matrix.length) > 15) notes.push(t.dense);
  if (o.margin < 2) notes.push(t.marginLow);

  const checker = 'repeating-conic-gradient(color-mix(in srgb, var(--muted) 22%, transparent) 0% 25%, transparent 0% 50%) 50% / 16px 16px';

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
      {/* content */}
      <div className="w-panel grid content-start gap-3 lg:col-start-1">
        <div className="w-seg self-start justify-self-start" role="group" aria-label={t.source}>
          {(['text', 'wifi'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)}>
              {s === 'text' ? t.text : t.wifi}
            </button>
          ))}
        </div>
        {source === 'text' ? (
          <div>
            <label className="w-label" htmlFor={`${uid}-text`}>
              {t.textLabel}
            </label>
            <textarea id={`${uid}-text`} className="w-textarea" style={{ minHeight: 110 }} value={text} placeholder={t.textPh} onChange={(e) => setText(e.target.value)} />
          </div>
        ) : (
          <div className="grid gap-3">
            <div>
              <label className="w-label" htmlFor={`${uid}-ssid`}>
                {t.ssid}
              </label>
              <input id={`${uid}-ssid`} className="w-input" value={wifi.ssid} autoComplete="off" onChange={(e) => setWifi({ ...wifi, ssid: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
              <div>
                <label className="w-label" htmlFor={`${uid}-pw`}>
                  {t.password}
                </label>
                <div className="flex gap-2">
                  <input
                    id={`${uid}-pw`}
                    className="w-input"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    autoComplete="off"
                    disabled={wifi.security === 'nopass'}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button type="button" className="w-btn icon shrink-0" aria-label={showPw ? t.hidePw : t.showPw} aria-pressed={showPw} onClick={() => setShowPw(!showPw)}>
                    {showPw ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </div>
              <div>
                <label className="w-label" htmlFor={`${uid}-sec`}>
                  {t.security}
                </label>
                <select id={`${uid}-sec`} className="w-select" value={wifi.security} onChange={(e) => setWifi({ ...wifi, security: e.target.value as WifiSecurity })}>
                  <option value="WPA">WPA/WPA2/WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">{t.none}</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="w-check" checked={wifi.hidden} onChange={(e) => setWifi({ ...wifi, hidden: e.target.checked })} />
              {t.hidden}
            </label>
            <p className="w-muted text-xs">{t.pwNote}</p>
          </div>
        )}
      </div>

      {/* preview */}
      <div className="grid content-start gap-3 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
        <div className="w-panel grid place-items-center p-5" style={{ background: o.bg === 'transparent' ? checker : undefined }}>
          {matrix ? (
            <svg
              ref={svgRef}
              xmlns="http://www.w3.org/2000/svg"
              viewBox={`0 0 ${size} ${size}`}
              className="block aspect-square w-full max-w-[300px]"
              role="img"
              aria-labelledby={`${uid}-title`}
              shapeRendering={o.style === 'square' ? 'crispEdges' : undefined}
              style={{ filter: `drop-shadow(0 0 calc(var(--glow) * 22px) color-mix(in srgb, ${glowColor} 70%, transparent))`, borderRadius: o.bg === 'transparent' ? 0 : 10 }}
            >
              <title id={`${uid}-title`}>{t.preview}</title>
              {gradient && (
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor={GRAD_STOPS[0]} />
                    <stop offset="1" stopColor={GRAD_STOPS[1]} />
                  </linearGradient>
                </defs>
              )}
              {bgHex && <rect width={size} height={size} fill={bgHex} />}
              <path d={path} fill={gradient ? `url(#${gradId})` : o.fg} fillRule="evenodd" />
            </svg>
          ) : (
            <div className="grid aspect-square w-full max-w-[300px] place-items-center rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">{tooLong ? '⚠' : t.empty}</div>
          )}
        </div>

        <div aria-live="polite" className="grid gap-1">
          {warnings.map((w) => (
            <p key={w} className="w-mono text-sm text-mag">
              ⚠ {w}
            </p>
          ))}
          {notes.map((n) => (
            <p key={n} className="w-muted text-xs">
              {n}
            </p>
          ))}
          {matrix && <p className="w-mono text-xs text-faint">{t.info(versionOf(matrix.length), matrix.length, bytes)}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button className="w-btn primary col-span-2" disabled={!matrix} onClick={() => void onPng()}>
            <ImageDown /> {t.png}
          </button>
          <button className="w-btn" disabled={!matrix} onClick={onSvg}>
            <Download /> {t.svg}
          </button>
          <button className="w-btn" disabled={!matrix} onClick={() => void onCopy()}>
            <Copy /> {t.copySvg}
          </button>
        </div>
      </div>

      {/* options */}
      <div className="w-panel grid content-start gap-4 lg:col-start-1">
        <div>
          <span className="w-label" id={`${uid}-ecl`}>
            {t.ecl}
          </span>
          <div className="w-seg" role="group" aria-labelledby={`${uid}-ecl`}>
            {ECLS.map((l) => (
              <button key={l} type="button" aria-pressed={o.ecl === l} title={t.eclHint(l, ECL_PCT[l])} onClick={() => set('ecl', l)}>
                {l}
              </button>
            ))}
          </div>
          <p className="w-muted mt-1 text-xs">{t.eclHint(o.ecl, ECL_PCT[o.ecl])}</p>
        </div>

        <div>
          <span className="w-label" id={`${uid}-fg`}>
            {t.color}
          </span>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby={`${uid}-fg`}>
            {SWATCHES.map((s) => {
              const on = o.fg.toLowerCase() === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={t.colors[s.key]}
                  title={t.colors[s.key]}
                  onClick={() => set('fg', s.id)}
                  className="h-9 w-9 rounded-full border-2 transition-transform hover:scale-110"
                  style={{
                    background: s.id === GRADIENT ? `linear-gradient(135deg, ${GRAD_STOPS[0]}, ${GRAD_STOPS[1]})` : s.id,
                    borderColor: on ? 'var(--text)' : 'var(--line)',
                    boxShadow: on ? `0 0 0 2px var(--bg), 0 0 14px ${s.id === GRADIENT ? GRAD_STOPS[0] : s.id}` : undefined,
                  }}
                />
              );
            })}
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="color"
                className="h-9 w-11 cursor-pointer rounded-lg border border-line bg-transparent p-0.5"
                value={gradient ? GRAD_STOPS[0] : o.fg}
                onChange={(e) => set('fg', e.target.value)}
              />
              {t.custom}
            </label>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="w-label" id={`${uid}-bg`}>
              {t.bg}
            </span>
            <div className="w-seg" role="group" aria-labelledby={`${uid}-bg`}>
              {BGS.map((b) => (
                <button key={b} type="button" aria-pressed={o.bg === b} onClick={() => set('bg', b)}>
                  {t.bgs[b]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="w-label" id={`${uid}-style`}>
              {t.style}
            </span>
            <div className="w-seg" role="group" aria-labelledby={`${uid}-style`}>
              {STYLES.map((s) => (
                <button key={s} type="button" aria-pressed={o.style === s} onClick={() => set('style', s)}>
                  {t.styles[s]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="w-label" htmlFor={`${uid}-margin`}>
            {t.margin}: {o.margin}
          </label>
          <input id={`${uid}-margin`} className="w-range" type="range" min={0} max={8} step={1} value={o.margin} onChange={(e) => set('margin', Number(e.target.value))} />
        </div>
      </div>
      {toast}
    </div>
  );
}
