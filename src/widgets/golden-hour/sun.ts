// Pure sun-time helpers for the Golden Hour tool (no React, no DOM) — unit tested in sun.test.ts.
//
// Phases (sun altitude, degrees):
//   night    < −6
//   blue     −6 … −4      (blue hour)
//   twilight −4 … −0.833  (rest of civil twilight)
//   golden   −0.833 … 6   (sunrise/sunset → golden hour end/start)
//   day      > 6
import * as SunCalc from 'suncalc';

// Register the −4° crossing once (guarded so HMR / repeated imports don't add it twice).
if (!SunCalc.times.some((row) => row[1] === 'blueHourMorningEnd')) {
  SunCalc.addTime(-4, 'blueHourMorningEnd', 'blueHourEveningStart');
}

export type Phase = 'night' | 'blue' | 'twilight' | 'golden' | 'day';
export const PHASES: Phase[] = ['night', 'blue', 'twilight', 'golden', 'day'];

export interface Segment {
  phase: Phase;
  start: Date;
  end: Date;
}

export interface TimeWindow {
  start: Date;
  end: Date;
  /** the window continues from the previous day / into the next day (clipped at midnight) */
  openStart: boolean;
  openEnd: boolean;
}

export interface SunDay {
  date: string; // YYYY-MM-DD (civil date in the location's time zone)
  dayStart: Date;
  dayEnd: Date;
  sunrise: Date | null;
  sunset: Date | null;
  solarNoon: Date | null;
  /** time with the sun above the horizon (sunrise altitude) during this civil day */
  dayLengthMs: number;
  morningBlue: TimeWindow | null;
  morningGolden: TimeWindow | null;
  eveningGolden: TimeWindow | null;
  eveningBlue: TimeWindow | null;
  /** 'day' = midnight sun, 'night' = polar night (sun never crosses the horizon) */
  polar: 'day' | 'night' | null;
  segments: Segment[];
}

const DAY_MS = 86_400_000;

/** Minutes the zone is ahead of UTC at the given instant (Seoul → 540). */
export function tzOffsetMinutes(at: Date, timeZone: string): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(at)) if (part.type !== 'literal') p[part.type] = Number(part.value);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  const whole = at.getTime() - (((at.getTime() % 1000) + 1000) % 1000);
  return Math.round((asUtc - whole) / 60000);
}

/** Civil date (YYYY-MM-DD) of an instant in a time zone. */
export function dateIn(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

export function parseDate(date: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function addDays(date: string, n: number): string {
  const p = parseDate(date);
  if (!p) return date;
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.toISOString().slice(0, 10);
}

const valid = (v: unknown): Date | null => (v instanceof Date && !Number.isNaN(v.getTime()) ? v : null);

function phaseOfAltitude(alt: number): Phase {
  if (alt >= 6) return 'day';
  if (alt >= -0.833) return 'golden';
  if (alt >= -4) return 'twilight';
  if (alt >= -6) return 'blue';
  return 'night';
}

/** Each sun-time name → the phase the sky enters at that moment, and whether the sun is rising. */
const TRANSITIONS: Array<[string, Phase, boolean]> = [
  ['dawn', 'blue', true],
  ['blueHourMorningEnd', 'twilight', true],
  ['sunrise', 'golden', true],
  ['goldenHourEnd', 'day', true],
  ['goldenHour', 'golden', false],
  ['sunset', 'twilight', false],
  ['blueHourEveningStart', 'blue', false],
  ['dusk', 'night', false],
];
const LEVEL: Record<Phase, number> = { night: 0, blue: 1, twilight: 2, golden: 3, day: 4 };

/** Sun times for the civil day `date` (YYYY-MM-DD) at a place, in its IANA time zone. */
export function computeSunDay(date: string, lat: number, lon: number, timeZone: string): SunDay {
  const p = parseDate(date) ?? [2000, 1, 1];
  const noonGuess = Date.UTC(p[0], p[1] - 1, p[2], 12);
  const offset = tzOffsetMinutes(new Date(noonGuess), timeZone);
  const dayStart = new Date(Date.UTC(p[0], p[1] - 1, p[2]) - offset * 60000);
  const dayEnd = new Date(dayStart.getTime() + DAY_MS);
  const civilNoon = new Date(noonGuess - offset * 60000);

  const t = SunCalc.getTimes(civilNoon, lat, lon, 0, offset);
  const get = (name: string) => valid(t[name]);
  const solarNoon = valid(t.solarNoon);

  // Walk the day's threshold crossings in time order; each one moves the sky into a known phase.
  const events = TRANSITIONS.map(([name, to, rising]) => ({ at: get(name), to, rising }))
    .filter((e): e is { at: Date; to: Phase; rising: boolean } => e.at !== null && e.at >= dayStart && e.at < dayEnd)
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  let current: Phase;
  if (events.length === 0) {
    // nothing crosses a threshold all day → one phase all day
    current = phaseOfAltitude(SunCalc.getPosition(solarNoon ?? civilNoon, lat, lon).altitude);
  } else {
    // the phase just before the first crossing is the neighbour on the other side of that threshold
    const first = events[0];
    current = PHASES[LEVEL[first.to] + (first.rising ? -1 : 1)] ?? first.to;
  }

  const segments: Segment[] = [];
  let cursor = dayStart;
  for (const e of events) {
    if (e.at > cursor) push(segments, current, cursor, e.at);
    current = e.to;
    cursor = e.at;
  }
  if (dayEnd > cursor) push(segments, current, cursor, dayEnd);

  const dayLengthMs = segments.filter((s) => s.phase === 'golden' || s.phase === 'day').reduce((n, s) => n + (s.end.getTime() - s.start.getTime()), 0);

  const noonMs = (solarNoon ?? civilNoon).getTime();
  const toWindow = (s: Segment): TimeWindow => ({
    start: s.start,
    end: s.end,
    openStart: s.start.getTime() === dayStart.getTime(),
    openEnd: s.end.getTime() === dayEnd.getTime(),
  });
  const morning = (phase: Phase) => {
    const s = segments.find((x) => x.phase === phase && x.start.getTime() < noonMs);
    return s ? toWindow(s) : null;
  };
  const evening = (phase: Phase) => {
    const s = [...segments].reverse().find((x) => x.phase === phase && x.end.getTime() > noonMs);
    return s ? toWindow(s) : null;
  };

  const sunrise = get('sunrise');
  const sunset = get('sunset');
  let polar: SunDay['polar'] = null;
  if (!sunrise && !sunset) {
    if (t.alwaysUp === true) polar = 'day';
    else if (t.alwaysDown === true) polar = 'night';
    else polar = dayLengthMs > DAY_MS / 2 ? 'day' : 'night';
  }

  return {
    date,
    dayStart,
    dayEnd,
    sunrise: sunrise && sunrise >= dayStart && sunrise < dayEnd ? sunrise : null,
    sunset: sunset && sunset >= dayStart && sunset < dayEnd ? sunset : null,
    solarNoon,
    dayLengthMs,
    morningBlue: morning('blue'),
    morningGolden: morning('golden'),
    eveningGolden: evening('golden'),
    eveningBlue: evening('blue'),
    polar,
    segments,
  };
}

function push(list: Segment[], phase: Phase, start: Date, end: Date) {
  const last = list[list.length - 1];
  if (last && last.phase === phase && last.end.getTime() === start.getTime()) last.end = end;
  else list.push({ phase, start, end });
}

export interface NextWindow {
  kind: 'golden' | 'blue';
  part: 'morning' | 'evening';
  start: Date;
  end: Date;
  active: boolean;
}

/** The golden/blue hour that is in progress now, or the next one to start (looks 3 days ahead). */
export function nextWindow(now: Date, lat: number, lon: number, timeZone: string): NextWindow | null {
  const today = dateIn(now, timeZone);
  const list: Array<Omit<NextWindow, 'active'>> = [];
  for (let i = 0; i < 3; i++) {
    const d = computeSunDay(addDays(today, i), lat, lon, timeZone);
    const add = (w: TimeWindow | null, kind: NextWindow['kind'], part: NextWindow['part']) => {
      if (w) list.push({ kind, part, start: w.start, end: w.end });
    };
    add(d.morningBlue, 'blue', 'morning');
    add(d.morningGolden, 'golden', 'morning');
    add(d.eveningGolden, 'golden', 'evening');
    add(d.eveningBlue, 'blue', 'evening');
  }
  // de-duplicate (an all-day window can be both "morning" and "evening") and merge windows that continue over midnight
  list.sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: Array<Omit<NextWindow, 'active'>> = [];
  for (const w of list) {
    const last = merged[merged.length - 1];
    if (last && last.kind === w.kind && w.start.getTime() <= last.end.getTime()) {
      if (w.end > last.end) last.end = w.end;
    } else merged.push({ ...w });
  }
  const found = merged.find((w) => w.end.getTime() > now.getTime());
  return found ? { ...found, active: found.start.getTime() <= now.getTime() } : null;
}

/** Split a duration into whole hours and minutes (rounded to the nearest minute, never negative). */
export function splitDuration(ms: number): { h: number; m: number } {
  const total = Math.max(0, Math.round(ms / 60000));
  return { h: Math.floor(total / 60), m: total % 60 };
}
