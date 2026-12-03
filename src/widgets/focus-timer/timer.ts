// Pure timer math for the focus timer. Time is always derived from an absolute
// `endsAt` timestamp (ms since epoch), never from a decrementing counter, so it
// stays correct in throttled background tabs and across reloads.

export type Mode = 'focus' | 'short' | 'long';
export const MODES: readonly Mode[] = ['focus', 'short', 'long'];

/** Minutes per mode. */
export interface Durations {
  focus: number;
  short: number;
  long: number;
}

export interface TimerState {
  mode: Mode;
  /** absolute end time while running, null while paused/idle */
  endsAt: number | null;
  /** time left while paused/idle (ignored while running) */
  remainingMs: number;
  /** focus sessions completed since the last long break */
  completedInCycle: number;
}

export const DEFAULT_DURATIONS: Durations = { focus: 25, short: 5, long: 15 };
export const LONG_BREAK_EVERY = 4;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 180;

export const clampMinutes = (n: number) => (Number.isFinite(n) ? Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(n))) : MIN_MINUTES);

export const durationMs = (d: Durations, mode: Mode) => clampMinutes(d[mode]) * 60_000;

export function initialState(d: Durations = DEFAULT_DURATIONS): TimerState {
  return { mode: 'focus', endsAt: null, remainingMs: durationMs(d, 'focus'), completedInCycle: 0 };
}

export const isRunning = (s: TimerState) => s.endsAt != null;

export function remainingAt(s: TimerState, now: number): number {
  return s.endsAt != null ? Math.max(0, s.endsAt - now) : Math.max(0, s.remainingMs);
}

/** 0 → just started, 1 → finished */
export function progressAt(s: TimerState, d: Durations, now: number): number {
  const total = durationMs(d, s.mode);
  return Math.min(1, Math.max(0, 1 - remainingAt(s, now) / total));
}

export function start(s: TimerState, now: number): TimerState {
  if (s.endsAt != null) return s;
  return { ...s, endsAt: now + Math.max(0, s.remainingMs) };
}

export function pause(s: TimerState, now: number): TimerState {
  if (s.endsAt == null) return s;
  return { ...s, endsAt: null, remainingMs: remainingAt(s, now) };
}

export function reset(s: TimerState, d: Durations): TimerState {
  return { ...s, endsAt: null, remainingMs: durationMs(d, s.mode) };
}

/** Switch mode manually: stops the timer and loads the full duration. */
export function switchMode(s: TimerState, d: Durations, mode: Mode): TimerState {
  return { ...s, mode, endsAt: null, remainingMs: durationMs(d, mode) };
}

/** Idle at the full duration of the current mode (never started). */
export const isPristine = (s: TimerState, d: Durations) => s.endsAt == null && s.remainingMs === durationMs(d, s.mode);

/** Which mode follows `mode`, and the new cycle counter. `counted` = the period really finished (not skipped). */
export function nextMode(mode: Mode, completedInCycle: number, counted: boolean): { mode: Mode; completedInCycle: number } {
  if (mode === 'focus') {
    const c = counted ? completedInCycle + 1 : completedInCycle;
    return c >= LONG_BREAK_EVERY ? { mode: 'long', completedInCycle: c } : { mode: 'short', completedInCycle: c };
  }
  if (mode === 'long') return { mode: 'focus', completedInCycle: 0 };
  return { mode: 'focus', completedInCycle };
}

/**
 * Move to the next period.
 * @param counted  true when the period ran out, false when skipped
 * @param autoStart start the next period right away
 * @param from     when the next period starts (usually the old endsAt to avoid drift, or now)
 */
export function advance(s: TimerState, d: Durations, opts: { counted: boolean; autoStart: boolean; from: number }): TimerState {
  const n = nextMode(s.mode, s.completedInCycle, opts.counted);
  const ms = durationMs(d, n.mode);
  return { mode: n.mode, completedInCycle: n.completedInCycle, endsAt: opts.autoStart ? opts.from + ms : null, remainingMs: ms };
}

/** When an auto-started period should begin: chain from the old end (no drift) unless that is long past (page was closed). */
export function chainStart(prevEndsAt: number, now: number, maxLagMs = 60_000): number {
  return now - prevEndsAt <= maxLagMs ? prevEndsAt : now;
}

/** "mm:ss" (or "h:mm:ss"); seconds are rounded up so 0:00 only shows when the time is really up. */
export function formatMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
}

/** Local calendar date "YYYY-MM-DD". */
export function localDateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export type DailyCounts = Record<string, number>;

/** Add one finished focus session to `date`, keeping only the newest `keep` days. */
export function bumpDaily(counts: DailyCounts, date: string, keep = 30): DailyCounts {
  const next: DailyCounts = { ...counts, [date]: (counts[date] ?? 0) + 1 };
  const days = Object.keys(next).sort();
  for (const k of days.slice(0, Math.max(0, days.length - keep))) delete next[k];
  return next;
}

/** Validate a persisted state (it may be corrupted or from another version). */
export function sanitizeState(raw: unknown, d: Durations): TimerState {
  if (!raw || typeof raw !== 'object') return initialState(d);
  const o = raw as Partial<Record<keyof TimerState, unknown>>;
  const mode = MODES.includes(o.mode as Mode) ? (o.mode as Mode) : 'focus';
  const endsAt = typeof o.endsAt === 'number' && Number.isFinite(o.endsAt) ? o.endsAt : null;
  const remainingMs = typeof o.remainingMs === 'number' && Number.isFinite(o.remainingMs) && o.remainingMs >= 0 ? o.remainingMs : durationMs(d, mode);
  const c = typeof o.completedInCycle === 'number' && Number.isFinite(o.completedInCycle) ? Math.max(0, Math.floor(o.completedInCycle)) : 0;
  return { mode, endsAt, remainingMs: Math.min(remainingMs, MAX_MINUTES * 60_000), completedInCycle: Math.min(c, LONG_BREAK_EVERY) };
}
