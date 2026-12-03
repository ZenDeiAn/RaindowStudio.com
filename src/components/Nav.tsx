import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Gamepad2, House, Images, Menu, Monitor, Moon, PenLine, Search, Smile, Sun, Wrench, X } from 'lucide-react';
import { useI18n, useTheme, type ThemeMode } from '@/app/providers';
import { en } from '@/i18n/en';
import { ko } from '@/i18n/ko';
import { zh } from '@/i18n/zh';
import { LANGS, type Lang } from '@/lib/types';
import { site } from '../../content/site';

const LANG_NAMES: Record<Lang, string> = { ko: ko.langName, en: en.langName, zh: zh.langName };

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

export function Nav({ onSearch }: { onSearch: () => void }) {
  const { t, lang, setLang } = useI18n();
  const { mode, resolved, setMode } = useTheme();
  const [menu, setMenu] = useState(false);
  const langPop = usePopover();
  const themePop = usePopover();
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname]);

  const links = [
    { to: '/', label: t.nav.home, end: true, Icon: House },
    { to: '/blog', label: t.nav.blog, Icon: PenLine },
    { to: '/gallery', label: t.nav.gallery, Icon: Images },
    { to: '/studio', label: t.nav.studio, Icon: Gamepad2 },
    { to: '/widgets', label: t.nav.widgets, Icon: Wrench },
    { to: '/about', label: t.nav.about, Icon: Smile },
  ];
  const themes: { m: ThemeMode; label: string; Icon: typeof Sun }[] = [
    { m: 'system', label: t.nav.themeSystem, Icon: Monitor },
    { m: 'dark', label: t.nav.themeDark, Icon: Moon },
    { m: 'light', label: t.nav.themeLight, Icon: Sun },
  ];
  const ThemeIcon = mode === 'system' ? Monitor : resolved === 'dark' ? Moon : Sun;
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className="nav">
      <div className="wrap">
        <Link to="/" className="brand" aria-label={`${site.brand}, ${t.nav.home}`}>
          <span className="brand-ring" aria-hidden="true">
            <img src="/emoji/rainbow.still.webp" alt="" width={20} height={20} />
          </span>
          {site.brand}
        </Link>
        <nav aria-label="Primary">
          <ul className="nav-links">
            {links.map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end={l.end} viewTransition>
                  <l.Icon className="nav-ico" aria-hidden="true" />
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="nav-actions">
          <button className="icon-btn search-btn" type="button" onClick={onSearch} aria-label={t.nav.search} aria-keyshortcuts="Control+K Meta+K">
            <Search />
            <span className="txt">{t.nav.search}</span>
            <span className="kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
          </button>

          <div className="rel" ref={langPop.ref}>
            <button className="icon-btn lang-btn" type="button" aria-haspopup="menu" aria-expanded={langPop.open} aria-label={t.nav.language} onClick={() => langPop.setOpen(!langPop.open)}>
              {lang.toUpperCase()}
            </button>
            {langPop.open && (
              <div className="pop" role="menu">
                {LANGS.map((l) => (
                  <button
                    key={l}
                    role="menuitemradio"
                    aria-checked={l === lang}
                    lang={l}
                    onClick={() => {
                      setLang(l);
                      langPop.setOpen(false);
                    }}
                  >
                    <span>{LANG_NAMES[l]}</span>
                    <span className="sub">{l.toUpperCase()}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rel" ref={themePop.ref}>
            <button className="icon-btn" type="button" aria-haspopup="menu" aria-expanded={themePop.open} aria-label={`${t.nav.theme}: ${themes.find((x) => x.m === mode)?.label}`} onClick={() => themePop.setOpen(!themePop.open)}>
              <ThemeIcon />
            </button>
            {themePop.open && (
              <div className="pop" role="menu">
                {themes.map(({ m, label, Icon }) => (
                  <button
                    key={m}
                    role="menuitemradio"
                    aria-checked={m === mode}
                    onClick={() => {
                      setMode(m);
                      themePop.setOpen(false);
                    }}
                  >
                    <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>
                      <Icon width={16} height={16} />
                      {label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button className="icon-btn menu-btn" type="button" aria-label={menu ? t.nav.closeMenu : t.nav.menu} aria-expanded={menu} aria-controls="mobileMenu" onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      <div className={`mobile-menu${menu ? ' open' : ''}`} id="mobileMenu">
        <ul>
          {links.map((l, i) => (
            <li key={l.to}>
              <NavLink to={l.to} end={l.end} tabIndex={menu ? 0 : -1} viewTransition>
                <l.Icon className="nav-ico" aria-hidden="true" />
                {l.label} <span>{String(i).padStart(2, '0')}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}
