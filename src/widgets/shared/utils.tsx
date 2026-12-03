import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lang, Localized } from '@/lib/types';

export { useNow, useReducedMotion } from '@/lib/hooks';

/** Pick the string for the current language from a {ko,en,zh} object. */
export const tr = <T,>(lang: Lang, m: Localized<T>): T => m[lang];

/** Small i18n helper for a widget: const t = useT(lang, STRINGS) where STRINGS = { ko: {...}, en: {...}, zh: {...} } */
export function pickStrings<T>(lang: Lang, strings: Record<Lang, T>): T {
  return strings[lang];
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** const [toast, show] = useToast();  …  show('Copied!');  …  return <>{toast}…</> */
export function useToast(ms = 1600) {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<number | undefined>(undefined);
  const show = useCallback(
    (m: string) => {
      setMsg(m);
      window.clearTimeout(t.current);
      t.current = window.setTimeout(() => setMsg(null), ms);
    },
    [ms],
  );
  useEffect(() => () => window.clearTimeout(t.current), []);
  const node = msg ? (
    <div className="w-toast" role="status">
      {msg}
    </div>
  ) : null;
  return [node, show] as const;
}

// ───────────── sound + notifications (no audio files: synthesized with WebAudio)
let ctx: AudioContext | null = null;
export function audioContext(): AudioContext {
  ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** A short neon "ding". Call from a user gesture at least once so the browser allows audio. */
export function chime(times = 2) {
  const ac = audioContext();
  const now = ac.currentTime;
  for (let i = 0; i < times; i++) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(i % 2 ? 1318.5 : 987.8, now + i * 0.22);
    g.gain.setValueAtTime(0.0001, now + i * 0.22);
    g.gain.exponentialRampToValueAtTime(0.25, now + i * 0.22 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + 0.5);
    o.connect(g).connect(ac.destination);
    o.start(now + i * 0.22);
    o.stop(now + i * 0.22 + 0.55);
  }
}

export async function ensureNotifyPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

export function notify(title: string, body?: string) {
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: '/resources/favicon/android-chrome-192x192.png' });
    } catch {
      /* some mobile browsers only allow notifications from a service worker */
    }
  }
}

/** Keep the screen awake while `active` (where supported). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) void lock.release();
      } catch {
        /* denied or unsupported */
      }
    };
    void acquire();
    const vis = () => {
      if (!document.hidden && !cancelled) void acquire();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', vis);
      void lock?.release();
    };
  }, [active]);
}
