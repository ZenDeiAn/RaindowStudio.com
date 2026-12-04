import { describe, expect, it } from 'vitest';
import { Scheduler } from './scheduler';
import { manualTimers } from './test-utils';

describe('Scheduler', () => {
  it('debounces edits', async () => {
    const t = manualTimers();
    let runs = 0;
    const s = new Scheduler(async () => void runs++, { debounceMs: 2500, focusThrottleMs: 20_000 }, t.timers);
    s.change();
    await t.advance(1000);
    s.change();
    await t.advance(2000);
    expect(runs).toBe(0);
    await t.advance(600);
    expect(runs).toBe(1);
  });

  it('throttles focus pulls', async () => {
    const t = manualTimers();
    let runs = 0;
    const s = new Scheduler(async () => void runs++, { debounceMs: 2500, focusThrottleMs: 20_000 }, t.timers);
    s.focus();
    await t.advance(1);
    s.focus();
    await t.advance(5000);
    s.focus();
    expect(runs).toBe(1);
    await t.advance(20_000);
    s.focus();
    await t.advance(1);
    expect(runs).toBe(2);
  });

  it('never runs two cycles at once, and re-runs once if asked meanwhile', async () => {
    const t = manualTimers();
    let active = 0;
    let max = 0;
    let runs = 0;
    let release!: () => void;
    const s = new Scheduler(
      () =>
        new Promise<void>((r) => {
          active++;
          runs++;
          max = Math.max(max, active);
          release = () => {
            active--;
            r();
          };
        }),
      { debounceMs: 10, focusThrottleMs: 0 },
      t.timers,
    );
    void s.now();
    void s.now();
    void s.now();
    expect(runs).toBe(1);
    release();
    await t.advance(0);
    expect(runs).toBe(2);
    release();
    await t.advance(0);
    expect(runs).toBe(2);
    expect(max).toBe(1);
  });

  it('a failing cycle does not break the scheduler', async () => {
    const t = manualTimers();
    let runs = 0;
    const s = new Scheduler(
      async () => {
        runs++;
        throw new Error('boom');
      },
      { debounceMs: 10, focusThrottleMs: 0 },
      t.timers,
    );
    await s.now();
    await s.now();
    expect(runs).toBe(2);
  });

  it('stop cancels pending work', async () => {
    const t = manualTimers();
    let runs = 0;
    const s = new Scheduler(async () => void runs++, { debounceMs: 10, focusThrottleMs: 0 }, t.timers);
    s.change();
    s.stop();
    await t.advance(100);
    s.focus();
    await s.now();
    expect(runs).toBe(0);
  });
});
