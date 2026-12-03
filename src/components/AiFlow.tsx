// "How I work with AI" — five steps as an accessible tab list. Auto-advances only while on screen
// and until the visitor picks a step; no auto-advance with prefers-reduced-motion.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useI18n } from '@/app/providers';
import { useReducedMotion } from '@/lib/hooks';
import { Emoji, type EmojiId } from './Emoji';
import { site } from '../../content/site';

const STEP_MS = 4200;

export function AiFlow() {
  const { t, lang } = useI18n();
  const reduce = useReducedMotion();
  const steps = site.aiFlow;
  const [k, setK] = useState(0);
  const [auto, setAuto] = useState(true);
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!root.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);

  const running = auto && visible && !reduce;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => !document.hidden && setK((x) => (x + 1) % steps.length), STEP_MS);
    return () => window.clearInterval(id);
  }, [running, steps.length]);

  const pick = (i: number, focus = false) => {
    setK(i);
    setAuto(false);
    if (focus) tabs.current[i]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const n = steps.length;
    const next = { ArrowRight: k + 1, ArrowDown: k + 1, ArrowLeft: k - 1, ArrowUp: k - 1, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    pick((next + n) % n, true);
  };

  const s = steps[k];
  return (
    <div ref={root} className={`flow${visible ? ' live' : ''}`} style={{ '--p': k / (steps.length - 1) } as CSSProperties}>
      <div className="flow-track" role="tablist" aria-label={t.about.aiTitle} onKeyDown={onKey}>
        <span className="flow-line" aria-hidden="true">
          <i />
        </span>
        {steps.map((st, i) => (
          <button
            key={i}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`flow-tab-${i}`}
            aria-selected={i === k}
            aria-controls="flow-panel"
            tabIndex={i === k ? 0 : -1}
            className={`flow-step${i === k ? ' on' : ''}${i < k ? ' done' : ''}`}
            onClick={() => pick(i)}
          >
            <span className="flow-node">
              <Emoji id={st.emoji as EmojiId} size={36} play={i === k ? 'view' : 'hover'} />
            </span>
            <span className="flow-n">{String(i + 1).padStart(2, '0')}</span>
            <span className="flow-title">{st.title[lang]}</span>
          </button>
        ))}
      </div>
      <div className="gcard flow-panel" role="tabpanel" id="flow-panel" aria-labelledby={`flow-tab-${k}`} aria-live={auto ? 'off' : 'polite'}>
        <div className="flow-body" key={k}>
          <div className="flow-tools">
            {s.tools.map((tool) => (
              <span className="chip" key={tool}>
                {tool}
              </span>
            ))}
          </div>
          <p>{s.text[lang]}</p>
        </div>
        {running && <span className="flow-timer" key={`tm${k}`} style={{ animationDuration: `${STEP_MS}ms` }} aria-hidden="true" />}
      </div>
    </div>
  );
}
