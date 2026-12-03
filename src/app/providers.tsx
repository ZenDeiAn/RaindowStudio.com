import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en } from '@/i18n/en';
import { ko, type Dict } from '@/i18n/ko';
import { zh } from '@/i18n/zh';
import { LANG_STORAGE_KEY, detectLang } from '@/i18n/detect';
import type { Lang } from '@/lib/types';

const DICTS: Record<Lang, Dict> = { ko, en, zh };

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

// ───────────────────────── language
interface I18nValue {
  lang: Lang;
  t: Dict;
  setLang: (l: Lang) => void;
}
const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const l = detectLang({ search: location.search, stored: read(LANG_STORAGE_KEY), languages: navigator.languages ?? [navigator.language] });
    if (new URLSearchParams(location.search).has('lang')) store(LANG_STORAGE_KEY, l);
    return l;
  });

  const setLang = useCallback((l: Lang) => {
    store(LANG_STORAGE_KEY, l);
    setLangState(l);
    // drop ?lang= so the address bar doesn't contradict the new choice
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.delete('lang');
      history.replaceState(history.state, '', url);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
  }, [lang]);

  const value = useMemo(() => ({ lang, t: DICTS[lang], setLang }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n outside provider');
  return v;
}

// ───────────────────────── theme: system (default) / dark / light
export type ThemeMode = 'system' | 'dark' | 'light';
const THEME_KEY = 'deian:theme';
interface ThemeValue {
  mode: ThemeMode;
  resolved: 'dark' | 'light';
  setMode: (m: ThemeMode) => void;
}
const ThemeContext = createContext<ThemeValue | null>(null);

const mql = () => window.matchMedia('(prefers-color-scheme: light)');

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    const m = (document.documentElement.dataset.themeMode as ThemeMode) || (read(THEME_KEY) as ThemeMode) || 'system';
    return m === 'dark' || m === 'light' ? m : 'system';
  });
  const [systemLight, setSystemLight] = useState(() => mql().matches);

  useEffect(() => {
    const q = mql();
    const on = () => setSystemLight(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);

  const resolved: 'dark' | 'light' = mode === 'system' ? (systemLight ? 'light' : 'dark') : mode;

  useEffect(() => {
    const d = document.documentElement;
    d.dataset.theme = resolved;
    d.dataset.themeMode = mode;
  }, [resolved, mode]);

  const setMode = useCallback((m: ThemeMode) => {
    store(THEME_KEY, m);
    setModeState(m);
  }, []);

  const value = useMemo(() => ({ mode, resolved, setMode }), [mode, resolved, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme outside provider');
  return v;
}
