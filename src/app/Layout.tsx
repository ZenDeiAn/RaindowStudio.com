import { Suspense, lazy, useEffect, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation, useNavigation } from 'react-router-dom';
import { Footer } from '@/components/Footer';
import { MusicPlayer } from '@/components/MusicPlayer';
import { Nav } from '@/components/Nav';
import { initAnalytics, trackPage } from '@/lib/analytics';
import { useI18n } from './providers';

const CommandPalette = lazy(() => import('@/components/CommandPalette'));

/** Reveal-on-scroll for every `.reveal` element, including ones rendered later. */
function useReveal() {
  const loc = useLocation();
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = document.getElementById('main');
    if (!root) return;
    if (reduce || !('IntersectionObserver' in window)) {
      root.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
      return;
    }
    let k = 0;
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          (en.target as HTMLElement).style.setProperty('--d', `${(k++ % 6) * 60}ms`);
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
        k = 0;
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    const scan = () => root.querySelectorAll('.reveal:not(.in)').forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [loc.pathname]);
}

/** Cursor spotlight on neon cards (one delegated listener). */
function useSpotlight() {
  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches) return;
    const on = (e: PointerEvent) => {
      const c = (e.target as Element | null)?.closest?.('.gcard') as HTMLElement | null;
      if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - r.left}px`);
      c.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    document.addEventListener('pointermove', on, { passive: true });
    return () => document.removeEventListener('pointermove', on);
  }, []);
}

export function Layout() {
  const { t } = useI18n();
  const nav = useNavigation();
  const loc = useLocation();
  const [palette, setPalette] = useState(false);

  useReveal();
  useSpotlight();

  useEffect(() => {
    initAnalytics();
  }, []);
  useEffect(() => {
    trackPage(loc.pathname);
  }, [loc.pathname]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  return (
    <>
      <a className="skip" href="#main">
        {t.nav.skip}
      </a>
      {nav.state === 'loading' && <div className="route-progress" aria-hidden="true" />}
      <Nav onSearch={() => setPalette(true)} />
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      <MusicPlayer />
      {palette && (
        <Suspense fallback={null}>
          <CommandPalette onClose={() => setPalette(false)} />
        </Suspense>
      )}
      {/* opening a photo (/gallery/:id) must not scroll the grid back to the top */}
      <ScrollRestoration getKey={(l) => (l.pathname.startsWith('/gallery') ? '/gallery' : l.pathname)} />
    </>
  );
}
