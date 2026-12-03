// EXIF Viewer & Cleaner — read camera data / GPS from a photo and save a metadata-free copy.
// The photo never leaves the browser: exifr parses it locally (lazy-loaded) and cleaning is a canvas re-encode.
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { CircleCheck, Download, ExternalLink, ImagePlus, Loader2, MapPinned, ShieldCheck, TriangleAlert } from 'lucide-react';
import type { WidgetProps } from '../registry';
import type { Lang } from '@/lib/types';
import { downloadBlob, pickStrings } from '../shared/utils';
import { countPersonalTags, readAllTags, stripMetadata } from './clean';
import {
  cleanFileName,
  extractGps,
  formatAperture,
  formatBytes,
  formatCamera,
  formatCoord,
  formatFocal,
  formatLens,
  formatShutter,
  formatTagValue,
  osmUrl,
  pickDate,
  pickIso,
  type Tags,
} from './format';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';
const LOCALE: Record<Lang, string> = { ko: 'ko-KR', en: 'en-GB', zh: 'zh-CN' };

const STRINGS = {
  ko: {
    drop: '사진을 끌어다 놓거나 눌러서 고르세요', formats: 'JPEG · PNG · WebP · HEIC(브라우저가 지원하면)',
    privacy: '사진은 브라우저 안에서만 읽고 처리해요. 어디에도 업로드되지 않아요.',
    another: '다른 사진', reading: '메타데이터 읽는 중…', readFail: '메타데이터를 읽지 못했어요. 지원하지 않는 형식일 수 있어요.',
    notImage: '이미지 파일이 아니에요.', noMeta: '이 사진에는 EXIF 메타데이터가 없어요.',
    gpsTitle: '이 사진에는 촬영 위치(GPS)가 들어 있어요', gpsBody: '원본 파일을 받은 사람은 누구나 어디서 찍었는지 알 수 있어요. 올리기 전에 지우는 걸 추천해요.',
    gpsUndecodable: 'GPS 태그가 있지만 좌표를 해석하지 못했어요.', openMap: 'OpenStreetMap에서 열기', noGps: '위치 정보 없음',
    camera: '카메라', lens: '렌즈', focal: '초점거리', aperture: '조리개', shutter: '셔터속도', iso: 'ISO', date: '촬영 일시', dimensions: '크기', software: '소프트웨어',
    allTags: (n: number) => `모든 태그 (${n})`, tag: '태그', value: '값', eq: '환산',
    clean: '메타데이터 모두 지우고 다운로드', cleaning: '처리 중…', original: '원본', cleaned: '정리됨',
    verified: '확인 완료: 정리된 파일에 EXIF·GPS 메타데이터가 없어요.', notVerified: (n: number) => `정리된 파일에 태그 ${n}개가 남아 있어요.`,
    downscaled: (w: number, h: number) => `브라우저 한계 때문에 ${w}×${h}로 줄여서 저장했어요.`,
    cleanNote: 'JPEG(품질 92%)로 다시 저장해요. PNG는 PNG로 유지돼요. 색 프로필은 sRGB로 변환될 수 있어요.',
    decodeFail: '이 브라우저는 이 형식을 열 수 없어 정리할 수 없어요 (예: Safari 외 브라우저의 HEIC).',
  },
  en: {
    drop: 'Drop a photo here or click to choose', formats: 'JPEG · PNG · WebP · HEIC (if your browser can)',
    privacy: 'Your photo is read and processed inside your browser — nothing is uploaded.',
    another: 'Another photo', reading: 'Reading metadata…', readFail: "Couldn't read the metadata — the format may not be supported.",
    notImage: "That's not an image file.", noMeta: 'This photo has no EXIF metadata.',
    gpsTitle: 'This photo contains its GPS location', gpsBody: 'Anyone who gets the original file can see where it was taken. Consider removing it before posting.',
    gpsUndecodable: "GPS tags are present but the coordinates couldn't be decoded.", openMap: 'Open in OpenStreetMap', noGps: 'No location data',
    camera: 'Camera', lens: 'Lens', focal: 'Focal length', aperture: 'Aperture', shutter: 'Shutter', iso: 'ISO', date: 'Date taken', dimensions: 'Dimensions', software: 'Software',
    allTags: (n: number) => `All tags (${n})`, tag: 'Tag', value: 'Value', eq: 'eq.',
    clean: 'Remove all metadata & download', cleaning: 'Working…', original: 'Original', cleaned: 'Cleaned',
    verified: 'Verified: the cleaned file has no EXIF or GPS metadata.', notVerified: (n: number) => `${n} tags are still present in the cleaned file.`,
    downscaled: (w: number, h: number) => `Saved at ${w}×${h} because of browser canvas limits.`,
    cleanNote: 'Re-saved as JPEG (quality 92%); PNG stays PNG. The colour profile may be converted to sRGB.',
    decodeFail: "Your browser can't decode this format, so it can't be cleaned here (e.g. HEIC outside Safari).",
  },
  zh: {
    drop: '把照片拖到这里或点击选择', formats: 'JPEG · PNG · WebP · HEIC（浏览器支持时）',
    privacy: '照片只在你的浏览器里读取和处理，不会上传。',
    another: '换一张', reading: '正在读取元数据…', readFail: '无法读取元数据，可能是不支持的格式。',
    notImage: '这不是图片文件。', noMeta: '这张照片没有 EXIF 元数据。',
    gpsTitle: '这张照片包含拍摄位置（GPS）', gpsBody: '拿到原图的人都能看到拍摄地点。建议发布前清除。',
    gpsUndecodable: '存在 GPS 标签，但无法解析坐标。', openMap: '在 OpenStreetMap 中打开', noGps: '没有位置信息',
    camera: '相机', lens: '镜头', focal: '焦距', aperture: '光圈', shutter: '快门', iso: 'ISO', date: '拍摄时间', dimensions: '尺寸', software: '软件',
    allTags: (n: number) => `全部标签（${n}）`, tag: '标签', value: '值', eq: '等效',
    clean: '清除全部元数据并下载', cleaning: '处理中…', original: '原图', cleaned: '清除后',
    verified: '已验证：清除后的文件没有 EXIF 或 GPS 元数据。', notVerified: (n: number) => `清除后的文件仍有 ${n} 个标签。`,
    downscaled: (w: number, h: number) => `受浏览器画布限制，已缩小为 ${w}×${h} 保存。`,
    cleanNote: '重新保存为 JPEG（质量 92%），PNG 保持 PNG。色彩配置文件可能转换为 sRGB。',
    decodeFail: '你的浏览器无法解码此格式，因此无法在这里清除（例如 Safari 以外的 HEIC）。',
  },
};

interface Loaded {
  file: File;
  url: string;
  tags: Tags | null;
  readError: boolean;
  dims: { w: number; h: number } | null;
}

interface Cleaned {
  size: number;
  name: string;
  remaining: number;
  downscaled: { w: number; h: number } | null;
}

const isImage = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

export default function ExifTool({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState<'read' | 'clean' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cleaned, setCleaned] = useState<Cleaned | null>(null);
  const [over, setOver] = useState(false);
  const [previewOk, setPreviewOk] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);
  const loadId = useRef(0);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const open = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      if (!isImage(file)) {
        setError(t.notImage);
        return;
      }
      const id = ++loadId.current;
      setBusy('read');
      setError(null);
      setCleaned(null);
      setPreviewOk(true);
      const url = URL.createObjectURL(file);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;
      setLoaded({ file, url, tags: null, readError: false, dims: null });
      let tags: Tags | null = null;
      let readError = false;
      try {
        tags = await readAllTags(file);
      } catch {
        readError = true;
      }
      if (id !== loadId.current) return;
      setLoaded((l) => (l && l.url === url ? { ...l, tags, readError } : l));
      setBusy(null);
    },
    [t],
  );

  const clean = async () => {
    if (!loaded) return;
    const id = loadId.current;
    setBusy('clean');
    setError(null);
    try {
      const res = await stripMetadata(loaded.file);
      const name = cleanFileName(loaded.file.name, res.type);
      downloadBlob(res.blob, name);
      const remaining = await countPersonalTags(res.blob);
      if (id !== loadId.current) return;
      setCleaned({ size: res.blob.size, name, remaining, downscaled: res.downscaled ? { w: res.width, h: res.height } : null });
    } catch {
      if (id === loadId.current) setError(t.decodeFail);
    } finally {
      if (id === loadId.current) setBusy(null);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void open(e.dataTransfer.files[0]);
  };
  const dragProps = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop,
  };

  const tags = loaded?.tags ?? null;
  const gps = tags ? extractGps(tags) : null;
  const hasGpsTags = !!tags && (gps !== null || Object.keys(tags).some((k) => /^GPS(Latitude|Longitude)$/.test(k)));
  const tagEntries = tags ? Object.entries(tags).filter(([k]) => k !== 'latitude' && k !== 'longitude') : [];

  const dims =
    loaded?.dims ??
    (tags
      ? (() => {
          const w = tags.ExifImageWidth ?? tags.ImageWidth;
          const h = tags.ExifImageHeight ?? tags.ImageHeight;
          return typeof w === 'number' && typeof h === 'number' ? { w, h } : null;
        })()
      : null);
  const date = tags ? pickDate(tags) : null;
  const iso = tags ? pickIso(tags) : null;
  const summary: Array<[string, string | null]> = tags
    ? [
        [t.camera, formatCamera(tags.Make, tags.Model)],
        [t.lens, formatLens(tags)],
        [t.focal, formatFocal(tags.FocalLength, tags.FocalLengthIn35mmFormat, t.eq)],
        [t.aperture, formatAperture(tags.FNumber ?? tags.ApertureValue)],
        [t.shutter, formatShutter(tags.ExposureTime)],
        [t.iso, iso !== null ? String(iso) : null],
        [t.date, date ? new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: 'medium', timeStyle: 'short' }).format(date) : null],
        [t.dimensions, dims ? `${dims.w} × ${dims.h}` : null],
        [t.software, typeof tags.Software === 'string' ? tags.Software : null],
      ]
    : [];

  return (
    <div className="w-stack" {...(loaded ? dragProps : {})}>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void open(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!loaded ? (
        <button type="button" className={`w-drop w-full ${over ? 'over' : ''}`} onClick={() => inputRef.current?.click()} {...dragProps}>
          <ImagePlus aria-hidden />
          <span className="font-semibold">{t.drop}</span>
          <span className="text-xs text-faint">{t.formats}</span>
        </button>
      ) : (
        <div className={`w-panel flex items-center gap-3 ${over ? 'outline-2 outline-dashed outline-cyan' : ''}`} style={{ padding: 12 }}>
          {previewOk ? (
            <img
              src={loaded.url}
              alt=""
              className="h-16 w-16 flex-none rounded-lg border border-line object-cover"
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                setLoaded((l) => (l && l.url === loaded.url ? { ...l, dims: { w, h } } : l));
              }}
              onError={() => setPreviewOk(false)}
            />
          ) : (
            <div className="grid h-16 w-16 flex-none place-items-center rounded-lg border border-line text-faint" aria-hidden>
              <ImagePlus className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold" title={loaded.file.name}>
              {loaded.file.name}
            </div>
            <div className="w-mono text-xs text-faint">
              {formatBytes(loaded.file.size)} · {loaded.file.type || '?'}
            </div>
          </div>
          <button type="button" className="w-btn sm" onClick={() => inputRef.current?.click()}>
            <ImagePlus /> <span className="hidden sm:inline">{t.another}</span>
            <span className="sr-only sm:hidden">{t.another}</span>
          </button>
        </div>
      )}

      {error && (
        <p className="text-sm" style={{ color: '#ff4d6d' }} role="alert">
          {error}
        </p>
      )}

      {busy === 'read' && (
        <p className="w-muted flex items-center gap-2" role="status">
          <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden /> {t.reading}
        </p>
      )}

      {loaded && busy !== 'read' && (
        <>
          {loaded.readError && <p className="w-muted">{t.readFail}</p>}

          {/* ── location */}
          {hasGpsTags ? (
            <div
              className="w-panel"
              role="alert"
              style={{ borderColor: '#ff4d6d', background: 'color-mix(in srgb, #ff4d6d 10%, var(--card2))' }}
            >
              <div className="flex items-start gap-3">
                <MapPinned className="mt-0.5 h-6 w-6 flex-none" style={{ color: '#ff4d6d' }} aria-hidden />
                <div className="min-w-0">
                  <div className="font-semibold text-text">{t.gpsTitle}</div>
                  {gps ? (
                    <>
                      <div className="w-mono mt-1 text-sm text-text">{formatCoord(gps)}</div>
                      <a
                        className="mt-1 inline-flex items-center gap-1 text-sm text-cyan underline underline-offset-2"
                        href={osmUrl(gps)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t.openMap} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      </a>
                    </>
                  ) : (
                    <div className="mt-1 text-sm text-muted">{t.gpsUndecodable}</div>
                  )}
                  <p className="mt-2 text-sm text-muted">{t.gpsBody}</p>
                </div>
              </div>
            </div>
          ) : (
            !loaded.readError && (
              <div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold text-lime"
                  style={{ border: '1px solid color-mix(in srgb, var(--lime) 50%, transparent)', background: 'color-mix(in srgb, var(--lime) 10%, transparent)' }}
                >
                  <CircleCheck className="h-4 w-4" aria-hidden /> {t.noGps}
                </span>
              </div>
            )
          )}

          {/* ── summary */}
          {tags ? (
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {summary.map(([label, value]) => (
                <div key={label} className="w-panel min-w-0" style={{ padding: 14 }}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className={`mt-1 break-words font-semibold ${value ? 'text-text' : 'text-faint'}`}>{value ?? '—'}</dd>
                </div>
              ))}
            </dl>
          ) : (
            !loaded.readError && <p className="w-muted">{t.noMeta}</p>
          )}

          {tagEntries.length > 0 && (
            <details className="w-panel" style={{ padding: 14 }}>
              <summary className="cursor-pointer font-semibold">{t.allTags(tagEntries.length)}</summary>
              <div className="mt-3 max-h-[28rem] overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs text-faint">
                      <th scope="col" className="sticky top-0 bg-card2 py-1.5 pr-3 font-medium">
                        {t.tag}
                      </th>
                      <th scope="col" className="sticky top-0 bg-card2 py-1.5 font-medium">
                        {t.value}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {tagEntries.map(([k, v]) => (
                      <tr key={k} className="border-t border-line align-top">
                        <th scope="row" className="w-mono py-1.5 pr-3 text-xs font-medium text-muted">
                          {k}
                        </th>
                        <td className="w-mono py-1.5 text-xs break-all">{formatTagValue(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {/* ── clean */}
          <div className="w-panel w-stack" style={{ gap: 12 }}>
            <div>
              <button type="button" className="w-btn primary" onClick={() => void clean()} disabled={busy !== null}>
                {busy === 'clean' ? <Loader2 className="motion-safe:animate-spin" /> : <Download />}
                {busy === 'clean' ? t.cleaning : t.clean}
              </button>
            </div>
            <p className="w-muted text-xs">{t.cleanNote}</p>
            {cleaned && (
              <div className="w-stack" style={{ gap: 8 }} role="status">
                <div className="w-mono flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="text-muted">{t.original}</span>
                  <span className="font-semibold">{formatBytes(loaded.file.size)}</span>
                  <span className="text-faint">→</span>
                  <span className="text-muted">{t.cleaned}</span>
                  <span className="font-semibold">{formatBytes(cleaned.size)}</span>
                  <span className="text-xs text-faint">({cleaned.name})</span>
                </div>
                {cleaned.remaining === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-lime">
                    <ShieldCheck className="h-4 w-4 flex-none" aria-hidden /> {t.verified}
                  </p>
                ) : (
                  <p className="flex items-center gap-2 text-sm" style={{ color: '#ff4d6d' }}>
                    <TriangleAlert className="h-4 w-4 flex-none" aria-hidden /> {t.notVerified(cleaned.remaining)}
                  </p>
                )}
                {cleaned.downscaled && <p className="w-muted text-xs">{t.downscaled(cleaned.downscaled.w, cleaned.downscaled.h)}</p>}
              </div>
            )}
          </div>
        </>
      )}

      <p className="w-muted flex items-center gap-2 text-xs">
        <ShieldCheck className="h-4 w-4 flex-none text-lime" aria-hidden /> {t.privacy}
      </p>
    </div>
  );
}
