// Photo Palette — pull the dominant colours out of a photo. Everything happens locally:
// the image is downscaled onto a canvas (≤160 px) and clustered with k-means (./kmeans.ts, ~25 ms → main thread).
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { ClipboardCopy, Copy, Download, ImagePlus, ShieldCheck } from 'lucide-react';
import type { WidgetProps } from '../registry';
import { usePersistentState } from '../shared/storage';
import { copyText, downloadBlob, pickStrings, useToast } from '../shared/utils';
import { extractPalette, fitWithin, formatHsl, formatRgb, rgbToHex, sortSwatches, textOn, toCssVariables, type SortMode, type Swatch } from './kmeans';

const ID = 'palette';
const SAMPLE_SIDE = 160;
const K_OPTIONS = [4, 5, 6, 7, 8];

const STRINGS = {
  ko: {
    drop: '사진을 끌어다 놓거나, 눌러서 고르거나, 붙여넣기 하세요', pasteHint: '붙여넣기', privacy: '사진은 브라우저 안에서만 처리되고 어디에도 업로드되지 않아요.',
    another: '다른 사진', colors: '색 개수', sort: '정렬', byShare: '비율순', byLightness: '밝기순',
    copy: '복사', copied: (v: string) => `복사됨 ${v}`, downloadPng: '팔레트 PNG 저장', copyCss: 'CSS 변수로 복사', cssCopied: 'CSS 변수를 복사했어요',
    notImage: '이미지 파일이 아니에요.', decodeFail: '이 이미지를 열 수 없어요. 다른 형식(JPEG/PNG/WebP)으로 시도해 보세요.',
    noColors: '색을 찾지 못했어요 (완전히 투명한 이미지인가요?).', preview: '미리보기', share: '비율', strip: '팔레트',
  },
  en: {
    drop: 'Drop a photo here, click to choose, or paste', pasteHint: 'paste', privacy: 'Your photo is processed inside your browser — nothing is uploaded.',
    another: 'Another photo', colors: 'Colours', sort: 'Sort', byShare: 'By share', byLightness: 'By lightness',
    copy: 'Copy', copied: (v: string) => `Copied ${v}`, downloadPng: 'Download palette PNG', copyCss: 'Copy as CSS variables', cssCopied: 'CSS variables copied',
    notImage: "That's not an image file.", decodeFail: "Couldn't open this image. Try JPEG, PNG or WebP.",
    noColors: 'No colours found (is the image fully transparent?).', preview: 'Preview', share: 'share', strip: 'Palette',
  },
  zh: {
    drop: '把照片拖到这里、点击选择，或直接粘贴', pasteHint: '粘贴', privacy: '照片只在你的浏览器里处理，不会上传。',
    another: '换一张', colors: '颜色数', sort: '排序', byShare: '按占比', byLightness: '按明度',
    copy: '复制', copied: (v: string) => `已复制 ${v}`, downloadPng: '下载色卡 PNG', copyCss: '复制为 CSS 变量', cssCopied: '已复制 CSS 变量',
    notImage: '这不是图片文件。', decodeFail: '无法打开这张图片，请试试 JPEG、PNG 或 WebP。',
    noColors: '没有找到颜色（图片是全透明的吗？）。', preview: '预览', share: '占比', strip: '色卡',
  },
};

/** Decode an image file and return its downscaled RGBA pixels. */
async function samplePixels(url: string): Promise<Uint8ClampedArray> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  const { w, h } = fitWithin(img.naturalWidth, img.naturalHeight, SAMPLE_SIDE);
  if (!w || !h) throw new Error('empty image');
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2d context');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

function paletteBlob(list: Swatch[]): Promise<Blob | null> {
  const W = 1200;
  const H = 420;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  const bw = W / list.length;
  list.forEach((c, i) => {
    const x = Math.round(i * bw);
    ctx.fillStyle = rgbToHex(c);
    ctx.fillRect(x, 0, Math.round((i + 1) * bw) - x, H);
    ctx.fillStyle = textOn(c);
    ctx.textAlign = 'center';
    ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(rgbToHex(c).toUpperCase(), x + bw / 2, H - 54);
    ctx.globalAlpha = 0.7;
    ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(`${(c.share * 100).toFixed(1)}%`, x + bw / 2, H - 26);
    ctx.globalAlpha = 1;
  });
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export default function PhotoPalette({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const [toast, showToast] = useToast();
  const [k, setK] = usePersistentState<number>(ID, 'k', 6);
  const [sort, setSort] = usePersistentState<SortMode>(ID, 'sort', 'share');
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null);
  const [pixels, setPixels] = useState<Uint8ClampedArray | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);
  const loadId = useRef(0);

  const kk = K_OPTIONS.includes(k) ? k : 6;

  // revoke the last object URL when leaving the tool
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const loadFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setError(t.notImage);
        return;
      }
      const id = ++loadId.current;
      const url = URL.createObjectURL(file);
      try {
        const data = await samplePixels(url);
        if (id !== loadId.current) {
          URL.revokeObjectURL(url);
          return;
        }
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        setPreview({ url, name: file.name || 'image' });
        setPixels(data);
        setError(null);
      } catch {
        URL.revokeObjectURL(url);
        if (id === loadId.current) setError(t.decodeFail);
      }
    },
    [t],
  );

  // paste an image from the clipboard anywhere on the page
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) {
        e.preventDefault();
        void loadFile(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile]);

  const palette = useMemo(() => (pixels ? extractPalette(pixels, kk) : []), [pixels, kk]);
  const sorted = useMemo(() => sortSwatches(palette, sort), [palette, sort]);

  const copy = async (value: string) => {
    if (await copyText(value)) showToast(t.copied(value));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void loadFile(e.dataTransfer.files[0]);
  };
  const dragProps = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop,
  };

  const download = async () => {
    const blob = await paletteBlob(sorted);
    if (blob) downloadBlob(blob, `${(preview?.name ?? 'photo').replace(/\.[^.]+$/, '')}-palette.png`);
  };

  return (
    <div className="w-stack" {...(preview ? dragProps : {})}>
      {toast}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void loadFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!preview ? (
        <button type="button" className={`w-drop w-full ${over ? 'over' : ''}`} onClick={() => inputRef.current?.click()} {...dragProps}>
          <ImagePlus aria-hidden />
          <span className="font-semibold">{t.drop}</span>
          <span className="text-xs text-faint">
            <kbd className="w-kbd">Ctrl</kbd> + <kbd className="w-kbd">V</kbd> / <kbd className="w-kbd">⌘</kbd> + <kbd className="w-kbd">V</kbd> — {t.pasteHint}
          </span>
        </button>
      ) : (
        <div className={`grid gap-4 sm:grid-cols-[minmax(0,240px)_1fr] ${over ? 'rounded-2xl outline-2 outline-dashed outline-cyan' : ''}`}>
          <figure className="w-panel flex flex-col items-center gap-3" style={{ padding: 12 }}>
            <img src={preview.url} alt={t.preview} className="max-h-60 w-full rounded-lg object-contain" />
            <button type="button" className="w-btn sm w-full" onClick={() => inputRef.current?.click()}>
              <ImagePlus /> {t.another}
            </button>
          </figure>
          <div className="w-stack content-start">
            <div className="w-row">
              <div>
                <span className="w-label" id="pal-k">
                  {t.colors}
                </span>
                <div className="w-seg" role="group" aria-labelledby="pal-k">
                  {K_OPTIONS.map((n) => (
                    <button key={n} type="button" aria-pressed={kk === n} onClick={() => setK(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="w-label" id="pal-sort">
                  {t.sort}
                </span>
                <div className="w-seg" role="group" aria-labelledby="pal-sort">
                  <button type="button" aria-pressed={sort === 'share'} onClick={() => setSort('share')}>
                    {t.byShare}
                  </button>
                  <button type="button" aria-pressed={sort === 'lightness'} onClick={() => setSort('lightness')}>
                    {t.byLightness}
                  </button>
                </div>
              </div>
            </div>

            {sorted.length > 0 ? (
              <>
                <div className="flex h-20 overflow-hidden rounded-xl border border-line" role="group" aria-label={t.strip}>
                  {sorted.map((c) => {
                    const hex = rgbToHex(c);
                    return (
                      <button
                        key={hex + c.count}
                        type="button"
                        className="min-w-0 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-white"
                        style={{ flex: `${c.share} 1 0`, background: hex }}
                        title={`${hex} · ${(c.share * 100).toFixed(1)}%`}
                        aria-label={`${t.copy} ${hex}`}
                        onClick={() => void copy(hex)}
                      />
                    );
                  })}
                </div>
                <div className="w-row">
                  <button type="button" className="w-btn primary" onClick={() => void download()}>
                    <Download /> {t.downloadPng}
                  </button>
                  <button
                    type="button"
                    className="w-btn"
                    onClick={async () => {
                      if (await copyText(toCssVariables(sorted))) showToast(t.cssCopied);
                    }}
                  >
                    <ClipboardCopy /> {t.copyCss}
                  </button>
                </div>
              </>
            ) : (
              <p className="w-muted">{t.noColors}</p>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="text-sm" style={{ color: '#ff4d6d' }} role="alert">
          {error}
        </p>
      )}

      {sorted.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {sorted.map((c) => {
            const hex = rgbToHex(c);
            const rows: Array<[string, string]> = [
              ['HEX', hex],
              ['RGB', formatRgb(c)],
              ['HSL', formatHsl(c)],
            ];
            return (
              <li key={hex + c.count} className="w-panel flex gap-3" style={{ padding: 12 }}>
                <button
                  type="button"
                  className="flex w-20 flex-none items-end justify-start rounded-lg border border-line p-2 text-left"
                  style={{ background: hex, color: textOn(c) }}
                  aria-label={`${t.copy} ${hex}`}
                  onClick={() => void copy(hex)}
                >
                  <span className="w-mono text-xs font-semibold">{(c.share * 100).toFixed(1)}%</span>
                </button>
                <div className="min-w-0 flex-1">
                  {rows.map(([label, value]) => (
                    <button
                      key={label}
                      type="button"
                      className="group flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-card focus-visible:outline-2 focus-visible:outline-cyan"
                      onClick={() => void copy(value)}
                      aria-label={`${t.copy} ${value}`}
                    >
                      <span className="w-mono w-8 flex-none text-[11px] text-faint">{label}</span>
                      <span className="w-mono min-w-0 flex-1 truncate text-sm">{value}</span>
                      <Copy className="h-3.5 w-3.5 flex-none text-faint group-hover:text-cyan" aria-hidden />
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="w-muted flex items-center gap-2 text-xs">
        <ShieldCheck className="h-4 w-4 flex-none text-lime" aria-hidden /> {t.privacy}
      </p>
    </div>
  );
}
