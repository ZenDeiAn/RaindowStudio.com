import { describe, expect, it } from 'vitest';
import { addDays, computeSunDay, dateIn, nextWindow, splitDuration, tzOffsetMinutes } from './sun';

const SEOUL = { lat: 37.5665, lon: 126.978, tz: 'Asia/Seoul' };
const TROMSO = { lat: 69.6492, lon: 18.9553, tz: 'Europe/Oslo' };

const hm = (d: Date | null | undefined, tz: string) =>
  d ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) : null;
const minutesOf = (s: string | null) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : NaN);

describe('time zone helpers', () => {
  it('computes offsets', () => {
    expect(tzOffsetMinutes(new Date('2026-06-21T03:00:00Z'), 'Asia/Seoul')).toBe(540);
    expect(tzOffsetMinutes(new Date('2026-06-21T03:00:00Z'), 'UTC')).toBe(0);
    expect(tzOffsetMinutes(new Date('2026-06-21T12:00:00Z'), 'Europe/Oslo')).toBe(120);
    expect(tzOffsetMinutes(new Date('2026-01-21T12:00:00Z'), 'America/New_York')).toBe(-300);
  });
  it('formats and shifts civil dates', () => {
    expect(dateIn(new Date('2026-06-20T16:00:00Z'), 'Asia/Seoul')).toBe('2026-06-21');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('splits durations', () => {
    expect(splitDuration(2 * 3600_000 + 13 * 60_000)).toEqual({ h: 2, m: 13 });
    expect(splitDuration(-5)).toEqual({ h: 0, m: 0 });
    expect(splitDuration(59.6 * 60_000)).toEqual({ h: 1, m: 0 });
  });
});

describe('computeSunDay — Seoul', () => {
  const summer = computeSunDay('2026-06-21', SEOUL.lat, SEOUL.lon, SEOUL.tz);
  const winter = computeSunDay('2026-12-21', SEOUL.lat, SEOUL.lon, SEOUL.tz);

  it('matches published sunrise / sunset within 3 minutes', () => {
    expect(Math.abs(minutesOf(hm(summer.sunrise, SEOUL.tz)) - (5 * 60 + 11))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutesOf(hm(summer.sunset, SEOUL.tz)) - (19 * 60 + 57))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutesOf(hm(winter.sunrise, SEOUL.tz)) - (7 * 60 + 43))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutesOf(hm(winter.sunset, SEOUL.tz)) - (17 * 60 + 17))).toBeLessThanOrEqual(3);
  });

  it('orders the windows: blue → golden … golden → blue', () => {
    const d = summer;
    expect(d.polar).toBeNull();
    expect(d.morningBlue && d.morningGolden && d.eveningGolden && d.eveningBlue).toBeTruthy();
    expect(d.morningBlue!.end <= d.morningGolden!.start).toBe(true);
    expect(d.morningGolden!.start.getTime()).toBe(d.sunrise!.getTime());
    expect(d.eveningGolden!.end.getTime()).toBe(d.sunset!.getTime());
    expect(d.eveningGolden!.end <= d.eveningBlue!.start).toBe(true);
    // blue hour lasts roughly 10–20 minutes at this latitude
    const blueMin = (d.morningBlue!.end.getTime() - d.morningBlue!.start.getTime()) / 60000;
    expect(blueMin).toBeGreaterThan(8);
    expect(blueMin).toBeLessThan(25);
  });

  it('segments tile the whole civil day without gaps', () => {
    for (const d of [summer, winter]) {
      expect(d.segments[0].start.getTime()).toBe(d.dayStart.getTime());
      expect(d.segments[d.segments.length - 1].end.getTime()).toBe(d.dayEnd.getTime());
      for (let i = 1; i < d.segments.length; i++) {
        expect(d.segments[i].start.getTime()).toBe(d.segments[i - 1].end.getTime());
        expect(d.segments[i].phase).not.toBe(d.segments[i - 1].phase);
      }
      expect(d.segments.map((s) => s.phase)).toEqual(['night', 'blue', 'twilight', 'golden', 'day', 'golden', 'twilight', 'blue', 'night']);
    }
  });

  it('day length is sunset − sunrise', () => {
    expect(summer.dayLengthMs).toBe(summer.sunset!.getTime() - summer.sunrise!.getTime());
    expect(summer.dayLengthMs / 3600_000).toBeGreaterThan(14.5);
    expect(winter.dayLengthMs / 3600_000).toBeLessThan(9.7);
  });
});

describe('computeSunDay — polar edge cases (Tromsø)', () => {
  it('midnight sun: always day/golden, no sunrise or sunset', () => {
    const d = computeSunDay('2026-06-21', TROMSO.lat, TROMSO.lon, TROMSO.tz);
    expect(d.polar).toBe('day');
    expect(d.sunrise).toBeNull();
    expect(d.sunset).toBeNull();
    expect(d.dayLengthMs).toBe(86_400_000);
    expect(d.morningBlue).toBeNull();
    expect(d.segments.every((s) => s.phase === 'day' || s.phase === 'golden')).toBe(true);
  });
  it('polar night: no day, but twilight/blue still happen', () => {
    const d = computeSunDay('2026-12-21', TROMSO.lat, TROMSO.lon, TROMSO.tz);
    expect(d.polar).toBe('night');
    expect(d.dayLengthMs).toBe(0);
    expect(d.morningGolden).toBeNull();
    expect(d.segments.some((s) => s.phase === 'blue')).toBe(true);
  });
  it('North pole in winter: one night segment, no crash', () => {
    const d = computeSunDay('2026-12-21', 89.9, 0, 'UTC');
    expect(d.segments).toHaveLength(1);
    expect(d.segments[0].phase).toBe('night');
    expect(nextWindow(new Date('2026-12-21T12:00:00Z'), 89.9, 0, 'UTC')).toBeNull();
  });
});

describe('nextWindow', () => {
  const day = computeSunDay('2026-06-21', SEOUL.lat, SEOUL.lon, SEOUL.tz);
  it('finds the evening golden hour in the afternoon', () => {
    const now = new Date('2026-06-21T06:00:00Z'); // 15:00 KST
    const w = nextWindow(now, SEOUL.lat, SEOUL.lon, SEOUL.tz)!;
    expect(w.kind).toBe('golden');
    expect(w.part).toBe('evening');
    expect(w.active).toBe(false);
    expect(w.start.getTime()).toBe(day.eveningGolden!.start.getTime());
  });
  it('reports an active window', () => {
    const now = new Date(day.eveningGolden!.start.getTime() + 60_000);
    const w = nextWindow(now, SEOUL.lat, SEOUL.lon, SEOUL.tz)!;
    expect(w.active).toBe(true);
    expect(w.kind).toBe('golden');
  });
  it('rolls over to tomorrow morning late at night', () => {
    const now = new Date('2026-06-21T14:30:00Z'); // 23:30 KST
    const w = nextWindow(now, SEOUL.lat, SEOUL.lon, SEOUL.tz)!;
    expect(w.kind).toBe('blue');
    expect(w.part).toBe('morning');
    expect(dateIn(w.start, SEOUL.tz)).toBe('2026-06-22');
  });
});
