import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DURATIONS,
  advance,
  bumpDaily,
  chainStart,
  clampMinutes,
  formatMs,
  initialState,
  isPristine,
  localDateKey,
  nextMode,
  pause,
  progressAt,
  remainingAt,
  reset,
  sanitizeState,
  start,
  switchMode,
} from './timer';

const d = DEFAULT_DURATIONS;
const MIN = 60_000;

describe('timer math', () => {
  it('starts idle at the full focus duration', () => {
    const s = initialState(d);
    expect(s).toEqual({ mode: 'focus', endsAt: null, remainingMs: 25 * MIN, completedInCycle: 0 });
    expect(isPristine(s, d)).toBe(true);
  });

  it('computes remaining time from an absolute end time', () => {
    const s = start(initialState(d), 1_000);
    expect(s.endsAt).toBe(1_000 + 25 * MIN);
    expect(remainingAt(s, 1_000 + 10 * MIN)).toBe(15 * MIN);
    // a long gap (throttled background tab) does not drift
    expect(remainingAt(s, 1_000 + 24 * MIN + 59_000)).toBe(1_000);
    expect(remainingAt(s, 1_000 + 99 * MIN)).toBe(0);
  });

  it('pause keeps the remaining time and resume continues from it', () => {
    let s = start(initialState(d), 0);
    s = pause(s, 5 * MIN);
    expect(s.endsAt).toBeNull();
    expect(remainingAt(s, 999 * MIN)).toBe(20 * MIN);
    s = start(s, 100 * MIN);
    expect(s.endsAt).toBe(120 * MIN);
    expect(isPristine(s, d)).toBe(false);
  });

  it('start and pause are idempotent', () => {
    const s = start(initialState(d), 0);
    expect(start(s, 50)).toBe(s);
    const p = pause(s, 10);
    expect(pause(p, 20)).toBe(p);
  });

  it('reset and switchMode load the full duration and stop', () => {
    const s = start(initialState(d), 0);
    expect(reset(s, d)).toMatchObject({ endsAt: null, remainingMs: 25 * MIN });
    expect(switchMode(s, d, 'long')).toMatchObject({ mode: 'long', endsAt: null, remainingMs: 15 * MIN });
  });

  it('reports progress between 0 and 1', () => {
    const s = start(initialState(d), 0);
    expect(progressAt(s, d, 0)).toBe(0);
    expect(progressAt(s, d, 12.5 * MIN)).toBeCloseTo(0.5);
    expect(progressAt(s, d, 50 * MIN)).toBe(1);
  });
});

describe('cycle', () => {
  it('goes to a long break after every 4 completed focus sessions', () => {
    let s = initialState(d);
    const seq: string[] = [];
    for (let i = 0; i < 10; i++) {
      s = advance(s, d, { counted: true, autoStart: false, from: 0 });
      seq.push(s.mode);
    }
    expect(seq).toEqual(['short', 'focus', 'short', 'focus', 'short', 'focus', 'long', 'focus', 'short', 'focus']);
  });

  it('skipping a focus session does not count it', () => {
    expect(nextMode('focus', 3, false)).toEqual({ mode: 'short', completedInCycle: 3 });
    expect(nextMode('focus', 3, true)).toEqual({ mode: 'long', completedInCycle: 4 });
    expect(nextMode('long', 4, false)).toEqual({ mode: 'focus', completedInCycle: 0 });
    expect(nextMode('short', 2, true)).toEqual({ mode: 'focus', completedInCycle: 2 });
  });

  it('auto-start chains from the previous end time', () => {
    const s = start(initialState(d), 0);
    const end = s.endsAt!;
    const n = advance(s, d, { counted: true, autoStart: true, from: chainStart(end, end + 900) });
    expect(n).toMatchObject({ mode: 'short', endsAt: end + 5 * MIN, completedInCycle: 1 });
    const idle = advance(s, d, { counted: true, autoStart: false, from: end });
    expect(idle.endsAt).toBeNull();
    expect(idle.remainingMs).toBe(5 * MIN);
  });

  it('does not chain from an end time that is long past', () => {
    expect(chainStart(1000, 1000 + 30_000)).toBe(1000);
    expect(chainStart(1000, 1000 + 3_600_000)).toBe(1000 + 3_600_000);
  });
});

describe('helpers', () => {
  it('formats time, rounding seconds up', () => {
    expect(formatMs(25 * MIN)).toBe('25:00');
    expect(formatMs(59_001)).toBe('01:00');
    expect(formatMs(1)).toBe('00:01');
    expect(formatMs(0)).toBe('00:00');
    expect(formatMs(-5)).toBe('00:00');
    expect(formatMs(90 * MIN)).toBe('1:30:00');
  });

  it('clamps minutes', () => {
    expect(clampMinutes(0)).toBe(1);
    expect(clampMinutes(1000)).toBe(180);
    expect(clampMinutes(12.6)).toBe(13);
    expect(clampMinutes(Number.NaN)).toBe(1);
  });

  it('builds a local date key', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('counts sessions per day and prunes old days', () => {
    let c = bumpDaily({}, '2026-12-01');
    c = bumpDaily(c, '2026-12-01');
    c = bumpDaily(c, '2026-12-02');
    expect(c).toEqual({ '2026-12-01': 2, '2026-12-02': 1 });
    expect(bumpDaily(c, '2026-12-03', 2)).toEqual({ '2026-12-02': 1, '2026-12-03': 1 });
  });

  it('sanitizes a corrupted persisted state', () => {
    expect(sanitizeState(null, d)).toEqual(initialState(d));
    expect(sanitizeState({ mode: 'nap', endsAt: 'x', remainingMs: -1, completedInCycle: 99 }, d)).toEqual({
      mode: 'focus',
      endsAt: null,
      remainingMs: 25 * MIN,
      completedInCycle: 4,
    });
    expect(sanitizeState({ mode: 'short', endsAt: 123, remainingMs: 1000, completedInCycle: 2 }, d)).toEqual({
      mode: 'short',
      endsAt: 123,
      remainingMs: 1000,
      completedInCycle: 2,
    });
  });
});
