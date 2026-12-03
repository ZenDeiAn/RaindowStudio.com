// Presentational pieces of the decision wheel: the SVG wheel, dice faces, the neon burst and their keyframes.
import { useEffect, useRef, type CSSProperties } from 'react';
import { audioContext } from '../shared/utils';
import { indexAtRotation } from './logic';

export const NEON = ['#ff2bd6', '#22e6ff', '#b6ff3b', '#7c6cff', '#ffb020', '#19e0a0', '#ff5a7a', '#3b8bff'];

/** Colour for segment i of n, avoiding the same colour on the seam between the last and first segment. */
export function segmentColor(i: number, n: number): string {
  const L = NEON.length;
  if (i === n - 1 && i > 0 && i % L === 0) return NEON[2];
  return NEON[i % L];
}

/** Scoped keyframes (the shared CSS kit has none for these). */
export const PICKER_CSS = `
@keyframes pk-burst { from { transform: translate(-50%, -50%) scale(.3); opacity: 1 } to { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(1); opacity: 0 } }
@keyframes pk-pop { 0% { transform: scale(.6); opacity: 0 } 60% { transform: scale(1.08); opacity: 1 } 100% { transform: scale(1) } }
@keyframes pk-shake { 0%,100% { transform: rotate(0) } 25% { transform: rotate(-14deg) translateY(-3px) } 75% { transform: rotate(12deg) translateY(2px) } }
@keyframes pk-in { from { transform: translateY(8px); opacity: 0 } to { transform: none; opacity: 1 } }
`;

/** A short click for the wheel ticker. */
function tick() {
  try {
    const ac = audioContext();
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1500, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.03);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 0.05);
  } catch {
    /* audio unavailable */
  }
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const R = 100;

function segmentPath(i: number, n: number): string {
  const a0 = rad((i * 360) / n);
  const a1 = rad(((i + 1) * 360) / n);
  const f = (v: number) => v.toFixed(3);
  return `M0 0L${f(R * Math.sin(a0))} ${f(-R * Math.cos(a0))}A${R} ${R} 0 ${360 / n > 180 ? 1 : 0} 1 ${f(R * Math.sin(a1))} ${f(-R * Math.cos(a1))}Z`;
}

function clip(s: string, max: number): string {
  const chars = Array.from(s);
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : s;
}

interface WheelProps {
  items: string[];
  rotation: number;
  duration: number;
  spinning: boolean;
  winner: number | null;
  sound: boolean;
  label: string;
}

export function Wheel({ items, rotation, duration, spinning, winner, sound, label }: WheelProps) {
  const n = items.length;
  const rotor = useRef<HTMLDivElement>(null);

  // Ticker: follow the real (animated) rotation and click whenever a segment boundary passes the pointer.
  useEffect(() => {
    const el = rotor.current;
    if (!spinning || !sound || !el || duration === 0) return;
    let raf = 0;
    let last = -1;
    let lastAt = 0;
    const loop = (now: number) => {
      const m = /matrix\(([^,]+),\s*([^,]+)/.exec(getComputedStyle(el).transform);
      if (m) {
        const deg = (Math.atan2(Number(m[2]), Number(m[1])) * 180) / Math.PI;
        const idx = indexAtRotation(deg, n);
        if (idx !== last) {
          if (last !== -1 && now - lastAt > 28) {
            tick();
            lastAt = now;
          }
          last = idx;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [spinning, sound, duration, n]);

  const font = n <= 4 ? 11 : n <= 8 ? 9.5 : n <= 14 ? 8 : 6.5;
  const maxChars = n <= 4 ? 14 : n <= 8 ? 12 : n <= 14 ? 11 : 9;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[420px]" role="img" aria-label={label}>
      {/* pointer */}
      <svg
        viewBox="0 0 24 24"
        className="absolute left-1/2 top-[-6px] z-10 h-8 w-8 -translate-x-1/2"
        style={{ filter: 'drop-shadow(0 0 calc(var(--glow) * 14px) var(--mag))' }}
        aria-hidden
      >
        <path d="M4 3h16l-8 18z" fill="var(--mag)" stroke="var(--bg)" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <div
        ref={rotor}
        className="h-full w-full rounded-full"
        style={{
          transform: `rotate(${rotation}deg)`,
          transition: spinning && duration > 0 ? `transform ${duration}ms cubic-bezier(0.12, 0.72, 0.08, 1)` : 'none',
          boxShadow: '0 0 calc(var(--glow) * 60px) -10px var(--cyan), 0 0 0 3px color-mix(in srgb, var(--cyan) 55%, transparent)',
          willChange: 'transform',
        }}
      >
        <svg viewBox="-104 -104 208 208" className="h-full w-full" aria-hidden>
          <circle r="103" fill="#07060c" />
          {items.map((item, i) => {
            const mid = ((i + 0.5) * 360) / n;
            const dim = winner !== null && winner !== i;
            // labels on the left half would read upside down — flip them so they stay upright at rest
            const flip = mid > 180;
            return (
              <g key={i} style={{ opacity: dim ? 0.38 : 1, transition: 'opacity .4s' }}>
                <path d={segmentPath(i, n)} fill={segmentColor(i, n)} stroke="#07060c" strokeWidth="1" />
                <text
                  transform={`rotate(${mid - 90}) translate(${R - 8} 0)${flip ? ' rotate(180)' : ''}`}
                  textAnchor={flip ? 'start' : 'end'}
                  dominantBaseline="central"
                  fontSize={font}
                  fontWeight={700}
                  fill="#07060c"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  {clip(item, maxChars)}
                </text>
              </g>
            );
          })}
          {winner !== null && <path d={segmentPath(winner, n)} fill="none" stroke="#fff" strokeWidth="2.5" />}
          <circle r="14" fill="#07060c" stroke="var(--cyan)" strokeWidth="2" />
          <circle r="4" fill="var(--mag)" />
        </svg>
      </div>
    </div>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};

export function DieFace({ value, color, rolling, reduced }: { value: number; color: string; rolling: boolean; reduced: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className="h-16 w-16 sm:h-20 sm:w-20"
      style={{
        filter: `drop-shadow(0 0 calc(var(--glow) * 16px) ${color})`,
        animation: rolling && !reduced ? 'pk-shake .18s linear infinite' : undefined,
      }}
      aria-hidden
    >
      <rect x="5" y="5" width="90" height="90" rx="20" fill="var(--card)" stroke={color} strokeWidth="4" />
      {PIPS[value]?.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="8.5" fill={color} />)}
    </svg>
  );
}

/** Neon particles flying out from the centre of the parent (parent must be position: relative). */
export function Burst({ seed }: { seed: number }) {
  const count = 16;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden key={seed}>
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + seed;
        const dist = 70 + ((i * 37 + seed * 13) % 50);
        const size = 5 + (i % 3) * 2;
        const style = {
          '--dx': `${Math.cos(a) * dist}px`,
          '--dy': `${Math.sin(a) * dist}px`,
          width: size,
          height: size,
          background: NEON[i % NEON.length],
          boxShadow: `0 0 10px ${NEON[i % NEON.length]}`,
          animation: 'pk-burst .9s cubic-bezier(.2,.7,.3,1) forwards',
        } as CSSProperties;
        return <span key={i} className="absolute left-1/2 top-1/2 rounded-full" style={style} />;
      })}
    </div>
  );
}
