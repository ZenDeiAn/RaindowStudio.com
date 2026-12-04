// When to run a sync cycle: debounced after edits, throttled on focus, never two at once.

export interface Timers {
  now(): number;
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export const browserTimers: Timers = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export interface SchedulerOptions {
  /** wait this long after the last edit before pushing */
  debounceMs: number;
  /** a focus / tab-visible pull runs at most this often */
  focusThrottleMs: number;
}

export class Scheduler {
  private timer: unknown = null;
  private running: Promise<void> | null = null;
  private again = false;
  private lastRun = -Infinity;
  private stopped = false;

  constructor(
    private readonly run: () => Promise<void>,
    private readonly opts: SchedulerOptions,
    private readonly timers: Timers = browserTimers,
  ) {}

  /** a local edit happened */
  change() {
    if (this.stopped) return;
    if (this.timer != null) this.timers.clear(this.timer);
    this.timer = this.timers.set(() => {
      this.timer = null;
      void this.now();
    }, this.opts.debounceMs);
  }

  /** window focus / tab became visible */
  focus() {
    if (this.stopped || this.running) return;
    if (this.timers.now() - this.lastRun < this.opts.focusThrottleMs) return;
    void this.now();
  }

  /** run right away (or right after the cycle in progress) */
  now(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.timer != null) {
      this.timers.clear(this.timer);
      this.timer = null;
    }
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.lastRun = this.timers.now();
    this.running = this.run()
      .catch(() => undefined)
      .finally(() => {
        this.running = null;
        if (this.again && !this.stopped) {
          this.again = false;
          void this.now();
        }
      });
    return this.running;
  }

  get busy() {
    return this.running != null;
  }
  get pendingChange() {
    return this.timer != null;
  }

  stop() {
    this.stopped = true;
    this.again = false;
    if (this.timer != null) this.timers.clear(this.timer);
    this.timer = null;
  }

  start() {
    this.stopped = false;
  }
}
