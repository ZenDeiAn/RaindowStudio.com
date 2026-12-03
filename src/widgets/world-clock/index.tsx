// World Clock — reference implementation for the tool pattern:
//  • default export component receiving { lang }
//  • strings for ko/en/zh live inside the tool (keeps the main bundle small)
//  • persistent state via usePersistentState(widgetId, key, initial)
//  • styling with the shared w-* classes (src/styles/widgets.css) + Tailwind utilities
import { useMemo, useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import type { WidgetProps } from '../registry';
import { usePersistentState } from '../shared/storage';
import { pickStrings, useNow } from '../shared/utils';

const ID = 'world-clock';

const STRINGS = {
  ko: { add: '도시 추가', reset: '지금으로', offset: '시간 이동', hint: '슬라이더로 시간을 옮겨 보며 모두에게 괜찮은 시간을 찾아보세요.', night: '밤', work: '업무 시간', remove: '삭제', today: '오늘', tomorrow: '내일', yesterday: '어제' },
  en: { add: 'Add city', reset: 'Now', offset: 'Shift time', hint: 'Slide through the day to find a time that works for everyone.', night: 'night', work: 'work hours', remove: 'Remove', today: 'today', tomorrow: 'tomorrow', yesterday: 'yesterday' },
  zh: { add: '添加城市', reset: '回到现在', offset: '调整时间', hint: '拖动滑块，找一个大家都方便的时间。', night: '夜间', work: '工作时间', remove: '删除', today: '今天', tomorrow: '明天', yesterday: '昨天' },
};

interface City {
  tz: string;
  name: { ko: string; en: string; zh: string };
}

const CITIES: City[] = [
  { tz: 'Asia/Seoul', name: { ko: '서울', en: 'Seoul', zh: '首尔' } },
  { tz: 'Asia/Shanghai', name: { ko: '베이징', en: 'Beijing', zh: '北京' } },
  { tz: 'Asia/Tokyo', name: { ko: '도쿄', en: 'Tokyo', zh: '东京' } },
  { tz: 'Asia/Hong_Kong', name: { ko: '홍콩', en: 'Hong Kong', zh: '香港' } },
  { tz: 'Asia/Singapore', name: { ko: '싱가포르', en: 'Singapore', zh: '新加坡' } },
  { tz: 'Asia/Bangkok', name: { ko: '방콕', en: 'Bangkok', zh: '曼谷' } },
  { tz: 'Australia/Sydney', name: { ko: '시드니', en: 'Sydney', zh: '悉尼' } },
  { tz: 'Europe/London', name: { ko: '런던', en: 'London', zh: '伦敦' } },
  { tz: 'Europe/Paris', name: { ko: '파리', en: 'Paris', zh: '巴黎' } },
  { tz: 'Europe/Berlin', name: { ko: '베를린', en: 'Berlin', zh: '柏林' } },
  { tz: 'America/New_York', name: { ko: '뉴욕', en: 'New York', zh: '纽约' } },
  { tz: 'America/Los_Angeles', name: { ko: '로스앤젤레스', en: 'Los Angeles', zh: '洛杉矶' } },
  { tz: 'America/Vancouver', name: { ko: '밴쿠버', en: 'Vancouver', zh: '温哥华' } },
  { tz: 'UTC', name: { ko: 'UTC', en: 'UTC', zh: 'UTC' } },
];

function partsIn(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour), m: Number(p.minute) };
}

function offsetLabel(d: Date, tz: string) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(d).find((p) => p.type === 'timeZoneName')?.value;
  return name?.replace('GMT', 'UTC') ?? '';
}

export default function WorldClock({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const now = useNow(1000);
  const [zones, setZones] = usePersistentState<string[]>(ID, 'zones', ['Asia/Seoul', 'Asia/Shanghai', 'Europe/London', 'America/Los_Angeles']);
  const [shift, setShift] = useState(0); // minutes
  const [adding, setAdding] = useState('');

  const at = useMemo(() => new Date(now.getTime() + shift * 60000), [now, shift]);
  const base = partsIn(at, zones[0] ?? 'Asia/Seoul').date;
  const available = CITIES.filter((c) => !zones.includes(c.tz));

  const dayWord = (date: string) => (date === base ? t.today : date > base ? t.tomorrow : t.yesterday);

  return (
    <div className="w-stack">
      <div className="grid gap-3 sm:grid-cols-2">
        {zones.map((tz, i) => {
          const city = CITIES.find((c) => c.tz === tz);
          const p = partsIn(at, tz);
          const work = p.h >= 9 && p.h < 18;
          const night = p.h < 7 || p.h >= 22;
          return (
            <div key={tz} className="w-panel relative" style={{ borderColor: i === 0 ? 'color-mix(in srgb, var(--cyan) 45%, var(--line))' : undefined }}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-semibold">{city?.name[lang] ?? tz}</div>
                  <div className="w-mono text-xs text-faint">
                    {offsetLabel(at, tz)} · {dayWord(p.date)}
                  </div>
                </div>
                {zones.length > 1 && (
                  <button className="w-btn sm icon" aria-label={t.remove} onClick={() => setZones(zones.filter((z) => z !== tz))}>
                    <X />
                  </button>
                )}
              </div>
              <div className="mt-3 flex items-end justify-between">
                <div className="w-mono text-5xl font-bold tabular-nums" style={{ color: night ? 'var(--muted)' : 'var(--text)' }}>
                  {String(p.h).padStart(2, '0')}:{String(p.m).padStart(2, '0')}
                </div>
                <span className="w-mono text-xs" style={{ color: work ? 'var(--lime)' : night ? 'var(--faint)' : 'var(--cyan)' }}>
                  {work ? `● ${t.work}` : night ? `☾ ${t.night}` : '○'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="w-panel">
        <div className="flex items-center justify-between">
          <span className="w-label">
            {t.offset}: {shift >= 0 ? '+' : ''}
            {Math.trunc(shift / 60)}h {Math.abs(shift % 60) ? `${Math.abs(shift % 60)}m` : ''}
          </span>
          <button className="w-btn sm" onClick={() => setShift(0)} disabled={shift === 0}>
            <RotateCcw /> {t.reset}
          </button>
        </div>
        <input className="w-range mt-2" type="range" min={-720} max={720} step={30} value={shift} onChange={(e) => setShift(Number(e.target.value))} aria-label={t.offset} />
        <p className="w-muted mt-2">{t.hint}</p>
      </div>

      {available.length > 0 && (
        <div className="w-row">
          <select className="w-select max-w-xs" value={adding} onChange={(e) => setAdding(e.target.value)} aria-label={t.add}>
            <option value="">{t.add}…</option>
            {available.map((c) => (
              <option key={c.tz} value={c.tz}>
                {c.name[lang]}
              </option>
            ))}
          </select>
          <button
            className="w-btn primary"
            disabled={!adding}
            onClick={() => {
              setZones([...zones, adding]);
              setAdding('');
            }}
          >
            <Plus /> {t.add}
          </button>
        </div>
      )}
    </div>
  );
}
