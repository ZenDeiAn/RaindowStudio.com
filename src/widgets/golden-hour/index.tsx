// Golden Hour — sunrise/sunset, golden & blue hour for a city (or the user's location) on a 24 h timeline.
// All maths lives in ./sun.ts (pure, unit tested). Nothing is sent anywhere: suncalc runs locally.
import { useMemo, useState } from 'react';
import { CalendarDays, LocateFixed, Loader2, MapPin } from 'lucide-react';
import type { WidgetProps } from '../registry';
import type { Lang } from '@/lib/types';
import { usePersistentState } from '../shared/storage';
import { pickStrings, useNow } from '../shared/utils';
import { computeSunDay, dateIn, nextWindow, splitDuration, type NextWindow, type Phase, type TimeWindow } from './sun';

const ID = 'golden-hour';

type Dur = (h: number, m: number) => string;

const STRINGS = {
  ko: {
    city: '도시', useLocation: '내 위치', locating: '위치 확인 중…', myLocation: '내 위치',
    locError: '위치를 가져오지 못했어요. 브라우저 권한을 확인해 주세요.', locUnsupported: '이 브라우저는 위치 기능을 지원하지 않아요.',
    locPrivacy: '위치는 이 기기에서 계산에만 쓰이고 어디로도 전송되지 않아요.',
    date: '날짜', today: '오늘', tomorrow: '내일',
    sunrise: '일출', sunset: '일몰', solarNoon: '남중 (태양 정오)', dayLength: '낮 길이',
    morningBlue: '아침 블루아워', morningGolden: '아침 골든아워', eveningGolden: '저녁 골든아워', eveningBlue: '저녁 블루아워',
    phase: { night: '밤', blue: '블루아워', twilight: '박명', golden: '골든아워', day: '낮' } as Record<Phase, string>,
    next: '다음 촬영 타이밍', happening: '지금 진행 중', none: '앞으로 며칠 동안 골든·블루아워가 없어요.',
    startsAt: '시작', endsAt: '종료',
    polarDay: '백야 — 해가 하루 종일 지지 않아요.', polarNight: '극야 — 해가 하루 종일 뜨지 않아요.',
    timeline: '24시간 타임라인', nowMarker: '지금', timesIn: '시간대', noEvent: '없음',
    dur: ((h, m) => (h ? `${h}시간 ${m}분` : `${m}분`)) as Dur,
    startsIn: (d: string) => `${d} 후`,
    left: (d: string) => `${d} 남음`,
  },
  en: {
    city: 'City', useLocation: 'Use my location', locating: 'Locating…', myLocation: 'My location',
    locError: "Couldn't get your location. Check the browser permission.", locUnsupported: 'This browser has no geolocation.',
    locPrivacy: 'Your location is only used for the calculation on this device — it is never sent anywhere.',
    date: 'Date', today: 'Today', tomorrow: 'tomorrow',
    sunrise: 'Sunrise', sunset: 'Sunset', solarNoon: 'Solar noon', dayLength: 'Day length',
    morningBlue: 'Morning blue hour', morningGolden: 'Morning golden hour', eveningGolden: 'Evening golden hour', eveningBlue: 'Evening blue hour',
    phase: { night: 'Night', blue: 'Blue hour', twilight: 'Twilight', golden: 'Golden hour', day: 'Day' } as Record<Phase, string>,
    next: 'Next good light', happening: 'Happening now', none: 'No golden or blue hour in the next few days.',
    startsAt: 'starts', endsAt: 'ends',
    polarDay: 'Midnight sun — the sun never sets today.', polarNight: 'Polar night — the sun never rises today.',
    timeline: '24-hour timeline', nowMarker: 'now', timesIn: 'Time zone', noEvent: 'none',
    dur: ((h, m) => (h ? `${h}h ${m}m` : `${m}m`)) as Dur,
    startsIn: (d: string) => `in ${d}`,
    left: (d: string) => `${d} left`,
  },
  zh: {
    city: '城市', useLocation: '使用我的位置', locating: '定位中…', myLocation: '我的位置',
    locError: '无法获取位置，请检查浏览器权限。', locUnsupported: '此浏览器不支持定位。',
    locPrivacy: '位置只在本机用于计算，不会发送到任何地方。',
    date: '日期', today: '今天', tomorrow: '明天',
    sunrise: '日出', sunset: '日落', solarNoon: '正午（太阳中天）', dayLength: '白昼时长',
    morningBlue: '清晨蓝调时刻', morningGolden: '清晨黄金时刻', eveningGolden: '傍晚黄金时刻', eveningBlue: '傍晚蓝调时刻',
    phase: { night: '夜晚', blue: '蓝调时刻', twilight: '晨昏', golden: '黄金时刻', day: '白天' } as Record<Phase, string>,
    next: '下一个拍摄时机', happening: '正在进行', none: '未来几天没有黄金或蓝调时刻。',
    startsAt: '开始', endsAt: '结束',
    polarDay: '极昼 —— 今天太阳不落。', polarNight: '极夜 —— 今天太阳不升。',
    timeline: '24 小时时间轴', nowMarker: '现在', timesIn: '时区', noEvent: '无',
    dur: ((h, m) => (h ? `${h}小时${m}分钟` : `${m}分钟`)) as Dur,
    startsIn: (d: string) => `${d}后`,
    left: (d: string) => `还剩${d}`,
  },
};

const LOCALE: Record<Lang, string> = { ko: 'ko-KR', en: 'en-GB', zh: 'zh-CN' };

/** Fixed sky colours — they describe the actual sky, so they're the same in dark and light themes. */
const PHASE_COLOR: Record<Phase, string> = {
  night: '#1b1e45',
  blue: '#3557ff',
  twilight: '#8f6bff',
  golden: '#ffb020',
  day: '#8fdcff',
};

interface City {
  id: string;
  lat: number;
  lon: number;
  tz: string;
  name: Record<Lang, string>;
}

const CITIES: City[] = [
  { id: 'seoul', lat: 37.5665, lon: 126.978, tz: 'Asia/Seoul', name: { ko: '서울', en: 'Seoul', zh: '首尔' } },
  { id: 'incheon', lat: 37.4563, lon: 126.7052, tz: 'Asia/Seoul', name: { ko: '인천', en: 'Incheon', zh: '仁川' } },
  { id: 'gangneung', lat: 37.7519, lon: 128.8761, tz: 'Asia/Seoul', name: { ko: '강릉', en: 'Gangneung', zh: '江陵' } },
  { id: 'busan', lat: 35.1796, lon: 129.0756, tz: 'Asia/Seoul', name: { ko: '부산', en: 'Busan', zh: '釜山' } },
  { id: 'jeju', lat: 33.4996, lon: 126.5312, tz: 'Asia/Seoul', name: { ko: '제주', en: 'Jeju', zh: '济州' } },
  { id: 'beijing', lat: 39.9042, lon: 116.4074, tz: 'Asia/Shanghai', name: { ko: '베이징', en: 'Beijing', zh: '北京' } },
  { id: 'shanghai', lat: 31.2304, lon: 121.4737, tz: 'Asia/Shanghai', name: { ko: '상하이', en: 'Shanghai', zh: '上海' } },
  { id: 'hangzhou', lat: 30.2741, lon: 120.1551, tz: 'Asia/Shanghai', name: { ko: '항저우', en: 'Hangzhou', zh: '杭州' } },
  { id: 'tokyo', lat: 35.6762, lon: 139.6503, tz: 'Asia/Tokyo', name: { ko: '도쿄', en: 'Tokyo', zh: '东京' } },
  { id: 'osaka', lat: 34.6937, lon: 135.5023, tz: 'Asia/Tokyo', name: { ko: '오사카', en: 'Osaka', zh: '大阪' } },
  { id: 'taipei', lat: 25.033, lon: 121.5654, tz: 'Asia/Taipei', name: { ko: '타이베이', en: 'Taipei', zh: '台北' } },
  { id: 'hongkong', lat: 22.3193, lon: 114.1694, tz: 'Asia/Hong_Kong', name: { ko: '홍콩', en: 'Hong Kong', zh: '香港' } },
  { id: 'singapore', lat: 1.3521, lon: 103.8198, tz: 'Asia/Singapore', name: { ko: '싱가포르', en: 'Singapore', zh: '新加坡' } },
  { id: 'bangkok', lat: 13.7563, lon: 100.5018, tz: 'Asia/Bangkok', name: { ko: '방콕', en: 'Bangkok', zh: '曼谷' } },
  { id: 'london', lat: 51.5072, lon: -0.1276, tz: 'Europe/London', name: { ko: '런던', en: 'London', zh: '伦敦' } },
  { id: 'paris', lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris', name: { ko: '파리', en: 'Paris', zh: '巴黎' } },
  { id: 'newyork', lat: 40.7128, lon: -74.006, tz: 'America/New_York', name: { ko: '뉴욕', en: 'New York', zh: '纽约' } },
  { id: 'losangeles', lat: 34.0522, lon: -118.2437, tz: 'America/Los_Angeles', name: { ko: '로스앤젤레스', en: 'Los Angeles', zh: '洛杉矶' } },
];

type Place = { kind: 'city'; id: string } | { kind: 'geo'; lat: number; lon: number; tz: string };

function resolvePlace(p: Place | null | undefined, lang: Lang, myLocation: string) {
  if (p && p.kind === 'geo' && Number.isFinite(p.lat) && Number.isFinite(p.lon) && validTz(p.tz)) {
    return { lat: p.lat, lon: p.lon, tz: p.tz, label: myLocation };
  }
  const c = CITIES.find((x) => p?.kind === 'city' && x.id === p.id) ?? CITIES[0];
  return { lat: c.lat, lon: c.lon, tz: c.tz, label: c.name[lang] };
}

function validTz(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const browserTz = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return validTz(tz) ? tz : 'UTC';
};

export default function GoldenHour({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const now = useNow(30_000);
  const [place, setPlace] = usePersistentState<Place>(ID, 'place', { kind: 'city', id: 'seoul' });
  const [date, setDate] = useState(''); // '' = today
  const [locating, setLocating] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);

  const loc = resolvePlace(place, lang, t.myLocation);
  const geo = place?.kind === 'geo' && loc.label === t.myLocation ? place : null;
  const selectValue = geo ? 'geo' : (CITIES.find((c) => place?.kind === 'city' && c.id === place.id)?.id ?? CITIES[0].id);
  const today = dateIn(now, loc.tz);
  const day = date || today;
  const isToday = day === today;

  const sun = useMemo(() => computeSunDay(day, loc.lat, loc.lon, loc.tz), [day, loc.lat, loc.lon, loc.tz]);
  const next = useMemo(() => nextWindow(now, loc.lat, loc.lon, loc.tz), [now, loc.lat, loc.lon, loc.tz]);

  const fmtTime = useMemo(() => {
    const f = new Intl.DateTimeFormat(LOCALE[lang], { timeZone: loc.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return (d: Date | null) => (d ? f.format(d) : '—');
  }, [lang, loc.tz]);
  const dur = (ms: number) => {
    const { h, m } = splitDuration(ms);
    return t.dur(h, m);
  };
  const fmtWindow = (w: TimeWindow | null) => (w ? `${w.openStart ? '… ' : ''}${fmtTime(w.start)} – ${fmtTime(w.end)}${w.openEnd ? ' …' : ''}` : t.noEvent);

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setGeoErr(t.locUnsupported);
      return;
    }
    setLocating(true);
    setGeoErr(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // ~1 km precision is plenty for sun times and keeps less personal data in localStorage
        const round = (n: number) => Math.round(n * 100) / 100;
        setPlace({ kind: 'geo', lat: round(pos.coords.latitude), lon: round(pos.coords.longitude), tz: browserTz() });
        setLocating(false);
      },
      () => {
        setGeoErr(t.locError);
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  };

  const span = sun.dayEnd.getTime() - sun.dayStart.getTime();
  const pct = (d: Date) => ((d.getTime() - sun.dayStart.getTime()) / span) * 100;
  const nowPct = isToday && now >= sun.dayStart && now < sun.dayEnd ? pct(now) : null;
  const timelineLabel = `${t.timeline}: ${sun.segments.map((s) => `${t.phase[s.phase]} ${fmtTime(s.start)}–${fmtTime(s.end)}`).join(', ')}`;

  const windowName = (w: NextWindow) =>
    w.kind === 'golden' ? (w.part === 'morning' ? t.morningGolden : t.eveningGolden) : w.part === 'morning' ? t.morningBlue : t.eveningBlue;

  const cards: Array<{ label: string; value: string; color?: string }> = [
    { label: t.morningBlue, value: fmtWindow(sun.morningBlue), color: PHASE_COLOR.blue },
    { label: t.morningGolden, value: fmtWindow(sun.morningGolden), color: PHASE_COLOR.golden },
    { label: t.eveningGolden, value: fmtWindow(sun.eveningGolden), color: PHASE_COLOR.golden },
    { label: t.eveningBlue, value: fmtWindow(sun.eveningBlue), color: PHASE_COLOR.blue },
  ];
  const basics: Array<{ label: string; value: string }> = [
    { label: t.sunrise, value: fmtTime(sun.sunrise) },
    { label: t.sunset, value: fmtTime(sun.sunset) },
    { label: t.solarNoon, value: fmtTime(sun.solarNoon) },
    { label: t.dayLength, value: dur(sun.dayLengthMs) },
  ];

  return (
    <div className="w-stack">
      {/* ── controls */}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label className="w-label" htmlFor="gh-city">
            {t.city}
          </label>
          <div className="flex gap-2">
            <select
              id="gh-city"
              className="w-select"
              value={selectValue}
              onChange={(e) => {
                if (e.target.value !== 'geo') setPlace({ kind: 'city', id: e.target.value });
              }}
            >
              {geo && (
                <option value="geo">
                  {t.myLocation} ({geo.lat.toFixed(2)}, {geo.lon.toFixed(2)})
                </option>
              )}
              {CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name[lang]}
                </option>
              ))}
            </select>
            <button type="button" className="w-btn icon sm:hidden" onClick={locate} disabled={locating} aria-label={locating ? t.locating : t.useLocation} title={t.useLocation}>
              {locating ? <Loader2 className="motion-safe:animate-spin" /> : <LocateFixed />}
            </button>
            <button type="button" className="w-btn hidden sm:inline-flex" onClick={locate} disabled={locating}>
              {locating ? <Loader2 className="motion-safe:animate-spin" /> : <LocateFixed />} {locating ? t.locating : t.useLocation}
            </button>
          </div>
        </div>
        <div>
          <label className="w-label" htmlFor="gh-date">
            {t.date}
          </label>
          <div className="flex gap-2">
            <input id="gh-date" type="date" className="w-input sm:w-44" value={day} onChange={(e) => setDate(e.target.value)} />
            <button type="button" className="w-btn" onClick={() => setDate('')} disabled={isToday}>
              <CalendarDays /> {t.today}
            </button>
          </div>
        </div>
      </div>
      {geoErr && (
        <p className="text-sm" style={{ color: '#ff4d6d' }} role="alert">
          {geoErr}
        </p>
      )}
      {geo && <p className="w-muted text-xs">{t.locPrivacy}</p>}

      {/* ── countdown */}
      <div className="w-panel" aria-live="polite">
        <span className="w-label">{next?.active ? t.happening : t.next}</span>
        {next ? (
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div className="flex items-center gap-2 text-lg font-semibold">
              <span
                className={`inline-block h-3 w-3 flex-none rounded-full ${next.active ? 'motion-safe:animate-pulse' : ''}`}
                style={{ background: PHASE_COLOR[next.kind], boxShadow: `0 0 12px ${PHASE_COLOR[next.kind]}` }}
                aria-hidden
              />
              {windowName(next)}
            </div>
            <div className="w-mono text-3xl font-bold tabular-nums" style={{ color: next.kind === 'golden' ? '#ffb020' : 'var(--cyan)' }}>
              {next.active ? t.left(dur(next.end.getTime() - now.getTime())) : t.startsIn(dur(next.start.getTime() - now.getTime()))}
            </div>
            <div className="w-mono w-full text-xs text-faint">
              {fmtTime(next.start)} – {fmtTime(next.end)}
              {dateIn(next.start, loc.tz) !== today ? ` · ${t.tomorrow}` : ''}
            </div>
          </div>
        ) : (
          <p className="w-muted">{t.none}</p>
        )}
      </div>

      {/* ── timeline */}
      <div className="w-panel">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="w-label">{t.timeline}</span>
          <span className="w-mono text-xs text-faint">
            <MapPin className="mr-1 inline h-3 w-3" aria-hidden />
            {loc.label} · {t.timesIn}: {loc.tz}
          </span>
        </div>
        <div className="relative mt-2">
          <div className="relative h-10 overflow-hidden rounded-xl border border-line" role="img" aria-label={timelineLabel}>
            {sun.segments.map((s) => (
              <div
                key={s.start.getTime()}
                className="absolute inset-y-0"
                style={{ left: `${pct(s.start)}%`, width: `${pct(s.end) - pct(s.start)}%`, background: PHASE_COLOR[s.phase] }}
                title={`${t.phase[s.phase]} ${fmtTime(s.start)}–${fmtTime(s.end)}`}
              />
            ))}
          </div>
          {nowPct !== null && (
            <div className="pointer-events-none absolute -top-1.5 -bottom-1.5" style={{ left: `${nowPct}%` }} aria-hidden>
              <div className="h-full w-0.5 -translate-x-1/2 rounded bg-text" style={{ boxShadow: '0 0 0 1px var(--bg), 0 0 10px var(--cyan)' }} />
            </div>
          )}
          <div className="relative mt-1 h-4 w-mono text-[11px] text-faint" aria-hidden>
            {[0, 6, 12, 18, 24].map((h) => (
              <span key={h} className="absolute" style={{ left: `${(h / 24) * 100}%`, transform: h === 0 ? 'none' : h === 24 ? 'translateX(-100%)' : 'translateX(-50%)' }}>
                {String(h).padStart(2, '0')}
              </span>
            ))}
          </div>
        </div>
        {nowPct !== null && (
          <p className="w-mono mt-1 text-xs text-muted">
            ▲ {t.nowMarker} {fmtTime(now)}
          </p>
        )}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
          {(['night', 'blue', 'twilight', 'golden', 'day'] as Phase[]).map((p) => (
            <li key={p} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-line" style={{ background: PHASE_COLOR[p] }} aria-hidden />
              {t.phase[p]}
            </li>
          ))}
        </ul>
        {sun.polar && <p className="mt-3 text-sm text-text">{sun.polar === 'day' ? t.polarDay : t.polarNight}</p>}
      </div>

      {/* ── windows */}
      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <div key={c.label} className="w-panel">
            <div className="flex items-center gap-2 text-sm text-muted">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.color }} aria-hidden />
              {c.label}
            </div>
            <div className="w-mono mt-1 text-2xl font-bold tabular-nums">{c.value}</div>
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {basics.map((b) => (
          <div key={b.label} className="w-panel" style={{ padding: 14 }}>
            <dt className="text-xs text-muted">{b.label}</dt>
            <dd className="w-mono mt-1 text-lg font-semibold tabular-nums">{b.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
