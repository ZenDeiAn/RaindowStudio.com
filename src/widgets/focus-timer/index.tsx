// Focus Timer — Pomodoro computed from an absolute end time (accurate in background tabs,
// survives reloads), with chime + notification, wake lock and a synthesized noise mixer.
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react';
import { Flame, Pause, Play, RotateCcw, SkipForward, Square, Volume2, X } from 'lucide-react';
import type { WidgetProps } from '../registry';
import { usePersistentState, wkey } from '../shared/storage';
import { audioContext, chime, ensureNotifyPermission, notify, pickStrings, useReducedMotion, useWakeLock } from '../shared/utils';
import {
  DEFAULT_DURATIONS,
  LONG_BREAK_EVERY,
  MAX_MINUTES,
  MIN_MINUTES,
  MODES,
  advance,
  bumpDaily,
  chainStart,
  clampMinutes,
  durationMs,
  formatMs,
  initialState,
  isPristine,
  localDateKey,
  pause,
  remainingAt,
  reset,
  sanitizeState,
  start,
  switchMode,
  type DailyCounts,
  type Durations,
  type Mode,
  type TimerState,
} from './timer';
import { CHANNELS, DEFAULT_VOLUMES, NoiseMixer, type Channel, type Volumes } from './noise';

const ID = 'focus-timer';

const STRINGS = {
  ko: {
    mode: { focus: '집중', short: '짧은 휴식', long: '긴 휴식' },
    modes: '모드',
    start: '시작',
    pause: '일시정지',
    resume: '계속',
    reset: '리셋',
    skip: '다음으로 건너뛰기',
    task: '지금 하는 일',
    taskPh: '무엇에 집중할까요?',
    clearTask: '할 일 지우기',
    today: (n: number) => `오늘 집중 ${n}회`,
    cycle: (n: number, of: number) => `긴 휴식까지 ${n}/${of}`,
    settings: '설정',
    minutes: '분',
    presets: '프리셋',
    autoStart: '다음 세션 자동 시작',
    keys: '단축키',
    keyStart: '시작/정지',
    keyReset: '리셋',
    doneFocus: '집중 시간 끝! 잠깐 쉬어요.',
    doneBreak: '휴식 끝! 다시 집중해요.',
    sound: '배경 소리',
    play: '재생',
    stop: '정지',
    ch: { rain: '빗소리', white: '화이트 노이즈', pink: '핑크 노이즈', brown: '브라운 노이즈' },
    volume: '음량',
    progress: '진행률',
  },
  en: {
    mode: { focus: 'Focus', short: 'Short break', long: 'Long break' },
    modes: 'Mode',
    start: 'Start',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    skip: 'Skip to next',
    task: 'Current task',
    taskPh: 'What are you focusing on?',
    clearTask: 'Clear task',
    today: (n: number) => `${n} focus session${n === 1 ? '' : 's'} today`,
    cycle: (n: number, of: number) => `${n}/${of} until long break`,
    settings: 'Settings',
    minutes: 'min',
    presets: 'Presets',
    autoStart: 'Auto-start next session',
    keys: 'Shortcuts',
    keyStart: 'start/pause',
    keyReset: 'reset',
    doneFocus: 'Focus session done! Take a break.',
    doneBreak: 'Break is over. Back to focus!',
    sound: 'Ambient sound',
    play: 'Play',
    stop: 'Stop',
    ch: { rain: 'Rain', white: 'White noise', pink: 'Pink noise', brown: 'Brown noise' },
    volume: 'volume',
    progress: 'Progress',
  },
  zh: {
    mode: { focus: '专注', short: '短休息', long: '长休息' },
    modes: '模式',
    start: '开始',
    pause: '暂停',
    resume: '继续',
    reset: '重置',
    skip: '跳到下一段',
    task: '当前任务',
    taskPh: '要专注做什么？',
    clearTask: '清除任务',
    today: (n: number) => `今天专注 ${n} 次`,
    cycle: (n: number, of: number) => `距长休息 ${n}/${of}`,
    settings: '设置',
    minutes: '分钟',
    presets: '预设',
    autoStart: '自动开始下一段',
    keys: '快捷键',
    keyStart: '开始/暂停',
    keyReset: '重置',
    doneFocus: '专注结束！休息一下吧。',
    doneBreak: '休息结束，继续专注！',
    sound: '环境声',
    play: '播放',
    stop: '停止',
    ch: { rain: '雨声', white: '白噪音', pink: '粉红噪音', brown: '棕色噪音' },
    volume: '音量',
    progress: '进度',
  },
};

const MODE_COLORS: Record<Mode, [string, string]> = {
  focus: ['var(--mag)', 'var(--cyan)'],
  short: ['var(--cyan)', 'var(--lime)'],
  long: ['var(--lime)', 'var(--cyan)'],
};

const PRESETS: Durations[] = [
  { focus: 25, short: 5, long: 15 },
  { focus: 50, short: 10, long: 20 },
  { focus: 15, short: 3, long: 10 },
];

/** Elements where single-key shortcuts must not fire. */
function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || !!t.closest('input, textarea, select, [contenteditable="true"]');
}
/** Elements where Space already has a native meaning (activate). */
const isActivatable = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, summary, [role="button"], [role="slider"]');

function sanitizeDurations(d: Partial<Durations> | null | undefined): Durations {
  return {
    focus: clampMinutes(d?.focus ?? DEFAULT_DURATIONS.focus),
    short: clampMinutes(d?.short ?? DEFAULT_DURATIONS.short),
    long: clampMinutes(d?.long ?? DEFAULT_DURATIONS.long),
  };
}

/** Number input that only commits valid values (so typing "15" via "1" works and clearing doesn't snap). */
function MinutesInput({ value, label, onCommit }: { value: number; label: string; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setDraft(String(value));
  }
  return (
    <input
      className="w-input w-mono text-center"
      type="number"
      inputMode="numeric"
      min={MIN_MINUTES}
      max={MAX_MINUTES}
      value={draft}
      aria-label={label}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(n) && n >= MIN_MINUTES && n <= MAX_MINUTES) onCommit(Math.round(n));
      }}
      onBlur={() => setDraft(String(value))}
    />
  );
}

export default function FocusTimer({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const reduced = useReducedMotion();
  const gradId = `ft${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [rawDurations, setDurations] = usePersistentState<Durations>(ID, 'durations', DEFAULT_DURATIONS);
  const durations = useMemo(() => sanitizeDurations(rawDurations), [rawDurations]);
  const [rawState, setState] = usePersistentState<TimerState>(ID, 'state', initialState(DEFAULT_DURATIONS));
  const state = useMemo(() => sanitizeState(rawState, durations), [rawState, durations]);
  const [autoStart, setAutoStart] = usePersistentState<boolean>(ID, 'autoStart', false);
  const [daily, setDaily] = usePersistentState<DailyCounts>(ID, 'daily', {});
  const [task, setTask] = usePersistentState<string>(ID, 'task', '');
  const [rawVolumes, setVolumes] = usePersistentState<Volumes>(ID, 'volumes', DEFAULT_VOLUMES);
  const volumes = useMemo<Volumes>(() => ({ ...DEFAULT_VOLUMES, ...rawVolumes }), [rawVolumes]);

  const [now, setNow] = useState(() => Date.now());
  const running = state.endsAt != null;
  const remaining = remainingAt(state, now);
  const total = durationMs(durations, state.mode);
  const fraction = Math.min(1, Math.max(0, remaining / total));
  const timeText = formatMs(remaining);
  const todayCount = daily[localDateKey(new Date(now))] ?? 0;

  useWakeLock(running);

  // ── ticking: a fast interval for the display + one precise timeout at the end time
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running]);

  useEffect(() => {
    if (state.endsAt == null) return;
    const id = window.setTimeout(() => setNow(Date.now()), Math.max(0, state.endsAt - Date.now()) + 15);
    return () => window.clearTimeout(id);
  }, [state.endsAt]);

  // ── a period ran out
  const handled = useRef<number | null>(null);
  const finish = useEffectEvent((endedAt: number) => {
    if (handled.current === endedAt) return;
    handled.current = endedAt;
    // another tab (same storage) may already have counted/announced this period
    const markKey = wkey(ID, 'lastDone');
    let first = true;
    try {
      first = localStorage.getItem(markKey) !== String(endedAt);
      if (first) localStorage.setItem(markKey, String(endedAt));
    } catch {
      /* storage unavailable: just continue */
    }
    const at = Date.now();
    const wasFocus = state.mode === 'focus';
    if (first && wasFocus) setDaily((d) => bumpDaily(d ?? {}, localDateKey(new Date(endedAt))));
    setState(advance(state, durations, { counted: true, autoStart, from: chainStart(endedAt, at) }));
    setNow(at);
    // don't make noise for a period that ended long ago (e.g. while the page was closed)
    if (first && at - endedAt < 60_000) {
      try {
        chime(3);
      } catch {
        /* audio unavailable */
      }
      notify(wasFocus ? t.doneFocus : t.doneBreak, task || undefined);
    }
  });

  useEffect(() => {
    if (state.endsAt != null && now >= state.endsAt) finish(state.endsAt);
  }, [now, state.endsAt]);

  // ── document.title while running (restores whatever title the page had)
  const modeLabel = t.mode[state.mode];
  const origTitle = useRef<string | null>(null);
  const lastTitle = useRef('');
  useEffect(() => {
    if (!running) return;
    if (document.title !== lastTitle.current) origTitle.current = document.title;
    const next = `▶ ${timeText} · ${modeLabel}`;
    document.title = next;
    lastTitle.current = next;
  }, [running, timeText, modeLabel]);
  useEffect(() => {
    if (!running) return;
    return () => {
      if (origTitle.current != null && document.title === lastTitle.current) document.title = origTitle.current;
      origTitle.current = null;
      lastTitle.current = '';
    };
  }, [running]);

  // ── actions
  const asked = useRef(false);
  const toggle = () => {
    const at = Date.now();
    if (state.endsAt != null) {
      setState(pause(state, at));
    } else {
      try {
        audioContext(); // unlock audio from this user gesture so the end chime can play
      } catch {
        /* no WebAudio */
      }
      if (!asked.current) {
        asked.current = true;
        void ensureNotifyPermission();
      }
      setState(start(state, at));
    }
    setNow(at);
  };
  const doReset = () => setState(reset(state, durations));
  const skip = () => {
    const at = Date.now();
    setState(advance(state, durations, { counted: false, autoStart: running, from: at }));
    setNow(at);
  };
  const changeMode = (m: Mode) => {
    if (m !== state.mode) setState(switchMode(state, durations, m));
  };
  const applyDurations = (nd: Durations) => {
    if (isPristine(state, durations)) setState({ ...state, remainingMs: durationMs(nd, state.mode) });
    setDurations(nd);
  };

  // ── keyboard: Space = start/pause, R = reset
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    if (isTypingTarget(e.target)) return;
    if (e.code === 'Space' || e.key === ' ') {
      if (isActivatable(e.target)) return;
      e.preventDefault();
      toggle();
    } else if (e.code === 'KeyR' || e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      doReset();
    }
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  // ── noise mixer
  const mixer = useRef<NoiseMixer | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(
    () => () => {
      mixer.current?.dispose();
      mixer.current = null;
    },
    [],
  );
  const toggleSound = () => {
    if (playing) {
      mixer.current?.stop();
      setPlaying(false);
      return;
    }
    try {
      mixer.current ??= new NoiseMixer(audioContext());
      let v = volumes;
      if (CHANNELS.every((c) => v[c] <= 0)) {
        v = { ...v, rain: DEFAULT_VOLUMES.rain };
        setVolumes(v);
      }
      mixer.current.start(v);
      setPlaying(true);
    } catch {
      /* WebAudio unavailable */
    }
  };
  const setVolume = (c: Channel, v: number) => {
    setVolumes({ ...volumes, [c]: v });
    mixer.current?.setVolume(c, v);
  };

  // ── ring geometry
  const R = 92;
  const C = 2 * Math.PI * R;
  const [c1, c2] = MODE_COLORS[state.mode];
  const presetIndex = PRESETS.findIndex((p) => p.focus === durations.focus && p.short === durations.short && p.long === durations.long);

  return (
    <div className="w-stack">
      {/* current task */}
      <div className="w-panel">
        <label className="w-label" htmlFor={`${gradId}-task`}>
          {t.task}
        </label>
        <div className="flex items-center gap-2">
          <input
            id={`${gradId}-task`}
            className="w-input"
            value={task}
            placeholder={t.taskPh}
            maxLength={200}
            onChange={(e) => setTask(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || (e.key === 'Enter' && !e.nativeEvent.isComposing)) e.currentTarget.blur();
            }}
          />
          {task && (
            <button className="w-btn icon" aria-label={t.clearTask} title={t.clearTask} onClick={() => setTask('')}>
              <X />
            </button>
          )}
        </div>
      </div>

      {/* timer */}
      <div className="w-panel flex flex-col items-center gap-5">
        <div className="w-seg max-w-full overflow-x-auto" role="group" aria-label={t.modes}>
          {MODES.map((m) => (
            <button key={m} type="button" aria-pressed={state.mode === m} onClick={() => changeMode(m)}>
              {t.mode[m]}
            </button>
          ))}
        </div>

        <div className="relative aspect-square w-full max-w-[340px]">
          <svg
            viewBox="0 0 200 200"
            className="absolute inset-0 h-full w-full -rotate-90"
            role="progressbar"
            aria-label={t.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((1 - fraction) * 100)}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={c1} />
                <stop offset="100%" stopColor={c2} />
              </linearGradient>
            </defs>
            <circle cx="100" cy="100" r={R} fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - fraction)}
              style={{
                filter: `drop-shadow(0 0 calc(var(--glow) * 10px) ${c1})`,
                transition: reduced ? 'none' : 'stroke-dashoffset .3s linear',
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            <span className="w-mono text-xs tracking-widest uppercase" style={{ color: c1 }}>
              {modeLabel}
            </span>
            <span className="w-big w-glow" style={{ fontSize: 'clamp(46px, 13vw, 84px)' }} aria-live="off">
              {timeText}
            </span>
            <span className="flex gap-1.5" aria-label={t.cycle(state.completedInCycle, LONG_BREAK_EVERY)} role="img">
              {Array.from({ length: LONG_BREAK_EVERY }, (_, i) => (
                <span
                  key={i}
                  className="h-2 w-2 rounded-full"
                  style={{
                    background: i < state.completedInCycle ? 'var(--mag)' : 'var(--line)',
                    boxShadow: i < state.completedInCycle ? '0 0 8px var(--mag)' : undefined,
                  }}
                />
              ))}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button className="w-btn icon round" onClick={doReset} aria-label={t.reset} title={`${t.reset} (R)`}>
            <RotateCcw />
          </button>
          <button
            className="w-btn primary xl round"
            onClick={toggle}
            aria-label={running ? t.pause : isPristine(state, durations) ? t.start : t.resume}
            title={`${running ? t.pause : t.start} (Space)`}
          >
            {running ? <Pause /> : <Play />}
          </button>
          <button className="w-btn icon round" onClick={skip} aria-label={t.skip} title={t.skip}>
            <SkipForward />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5 text-text">
            <Flame className="h-4 w-4 text-mag" aria-hidden /> {t.today(todayCount)}
          </span>
          <span className="w-mono text-xs text-faint">{t.cycle(state.completedInCycle, LONG_BREAK_EVERY)}</span>
        </div>
        <p className="hidden text-xs text-faint sm:block">
          {t.keys}: <kbd className="w-kbd">Space</kbd> {t.keyStart} · <kbd className="w-kbd">R</kbd> {t.keyReset}
        </p>
        <div className="sr-only" aria-live="polite">
          {running ? '' : `${modeLabel} ${timeText}`}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* settings */}
        <div className="w-panel grid gap-4">
          <span className="w-label mb-0">{t.settings}</span>
          <div className="grid grid-cols-3 gap-2">
            {MODES.map((m) => (
              <label key={m} className="grid gap-1 text-xs text-muted">
                <span>
                  {t.mode[m]} ({t.minutes})
                </span>
                <MinutesInput value={durations[m]} label={`${t.mode[m]} (${t.minutes})`} onCommit={(n) => applyDurations({ ...durations, [m]: n })} />
              </label>
            ))}
          </div>
          <div>
            <span className="w-label">{t.presets}</span>
            <div className="w-seg max-w-full overflow-x-auto" role="group" aria-label={t.presets}>
              {PRESETS.map((p, i) => (
                <button key={i} type="button" aria-pressed={presetIndex === i} onClick={() => applyDurations(p)} className="w-mono">
                  {p.focus}/{p.short}/{p.long}
                </button>
              ))}
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-3 text-sm text-text">
            <input type="checkbox" className="w-check" checked={autoStart} onChange={(e) => setAutoStart(e.target.checked)} />
            {t.autoStart}
          </label>
        </div>

        {/* noise mixer */}
        <div className="w-panel grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="w-label mb-0">{t.sound}</span>
            <button className={`w-btn sm ${playing ? '' : 'primary'}`} onClick={toggleSound} aria-pressed={playing}>
              {playing ? <Square /> : <Volume2 />} {playing ? t.stop : t.play}
            </button>
          </div>
          {CHANNELS.map((c) => (
            <div key={c} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-sm">
              <span className="truncate text-muted">{t.ch[c]}</span>
              <input
                className="w-range"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volumes[c]}
                aria-label={`${t.ch[c]} ${t.volume}`}
                onChange={(e) => setVolume(c, Number(e.target.value))}
              />
              <span className="w-mono text-right text-xs text-faint">{Math.round(volumes[c] * 100)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
