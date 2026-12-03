// Decision wheel: spin a neon wheel, roll dice or draw lots. Results are decided with crypto.getRandomValues
// before any animation starts; the list can be shared as ?items=a|b|c&mode=wheel.
import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Dices, Link2, Minus, Plus, RotateCw, Shuffle, Trash2, Volume2, VolumeX } from 'lucide-react';
import type { WidgetProps } from '../registry';
import { usePersistentState } from '../shared/storage';
import { audioContext, copyText, pickStrings, useReducedMotion, useToast } from '../shared/utils';
import { drawLots, MAX_ITEMS, MIN_ITEMS, nextRotation, parseItems, parseSharedItems, pickIndex, randomUnit, rollDice, serializeItems } from './logic';
import { Burst, DieFace, NEON, PICKER_CSS, Wheel } from './parts';
import { PRESETS, STRINGS } from './strings';

const ID = 'picker';
const MODES = ['wheel', 'dice', 'lots'] as const;
type Mode = (typeof MODES)[number];
const isMode = (v: string | null): v is Mode => MODES.includes(v as Mode);

export default function Picker({ lang }: WidgetProps) {
  const t = pickStrings(lang, STRINGS);
  const uid = useId();
  const reduced = useReducedMotion();
  const [params, setParams] = useSearchParams();
  const [toast, showToast] = useToast();

  const [saved, setSaved] = usePersistentState<string[]>(ID, 'items', PRESETS[0].items[lang]);
  const [storedMode, setMode] = usePersistentState<Mode>(ID, 'mode', 'wheel');
  const [muted, setMuted] = usePersistentState<boolean>(ID, 'muted', false);
  const [diceCount, setDiceCount] = usePersistentState<number>(ID, 'dice', 2);

  // Items from a shared link win until the user edits the list (saved items are left untouched until then).
  const [shared, setShared] = useState<string[] | null>(() => parseSharedItems(params.get('items')));
  const [urlMode] = useState(() => params.get('mode'));
  const mode: Mode = storedMode;
  useEffect(() => {
    if (isMode(urlMode)) setMode(urlMode);
  }, [urlMode, setMode]);

  const source = shared ?? saved;
  const items = source.slice(0, MAX_ITEMS);
  const [draft, setDraft] = useState(() => source.join('\n'));
  const parsedCount = parseItems(draft).length;
  const enough = items.length >= MIN_ITEMS;

  const clearShareParams = () => {
    if (!params.has('items') && !params.has('mode')) return;
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.delete('items');
        next.delete('mode');
        return next;
      },
      { replace: true },
    );
  };

  const commit = (list: string[]) => {
    setSaved(list);
    setShared(null);
    clearShareParams();
    setWinner(null);
    setLots(null);
  };

  // ───────── wheel
  const [rotation, setRotation] = useState(0);
  const [duration, setDuration] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);
  const spinItems = useRef<string[]>(items);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const spin = () => {
    if (spinning || !enough) return;
    if (!muted) audioContext(); // unlock audio inside the user gesture
    const n = items.length;
    const idx = pickIndex(n);
    const offset = 0.15 + randomUnit() * 0.7;
    const turns = 4 + pickIndex(3);
    const ms = reduced ? 0 : 4000 + pickIndex(2001);
    spinItems.current = items;
    setWinner(null);
    setDuration(ms);
    setRotation((r) => nextRotation(r, idx, n, turns, offset));
    const finish = () => {
      setSpinning(false);
      setWinner(idx);
      setBurst((b) => b + 1);
    };
    if (ms === 0) {
      finish();
      return;
    }
    setSpinning(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(finish, ms + 60);
  };

  const result = winner !== null ? spinItems.current[winner] : null;

  // ───────── dice
  const [dice, setDice] = useState<number[]>(() => Array.from({ length: diceCount }, (_, i) => (i % 6) + 1));
  const [rolling, setRolling] = useState(false);
  const [rolled, setRolled] = useState(false);
  const rollTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(rollTimer.current), []);

  const roll = () => {
    if (rolling) return;
    const final = rollDice(diceCount);
    if (reduced) {
      setDice(final);
      setRolled(true);
      return;
    }
    setRolling(true);
    setRolled(false);
    const started = performance.now();
    window.clearInterval(rollTimer.current);
    rollTimer.current = window.setInterval(() => {
      if (performance.now() - started >= 700) {
        window.clearInterval(rollTimer.current);
        setDice(final);
        setRolling(false);
        setRolled(true);
      } else {
        setDice(rollDice(diceCount));
      }
    }, 70);
  };
  const total = dice.reduce((a, b) => a + b, 0);

  // ───────── draw lots
  const [drawN, setDrawN] = useState(1);
  const [lots, setLots] = useState<string[] | null>(null);
  const [drawSeq, setDrawSeq] = useState(0);
  const n = Math.min(Math.max(1, drawN), Math.max(1, items.length));

  const shareLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}?items=${serializeItems(items)}&mode=${mode}`;
    showToast((await copyText(url)) ? t.linkCopied : t.copyFail);
  };

  const live =
    mode === 'wheel' ? (spinning ? t.spinning : result !== null ? t.resultIs(result) : '') : mode === 'dice' ? (rolled ? t.rolled(dice, total) : '') : lots ? t.drawn(lots.join(', ')) : '';

  return (
    <div className="w-stack">
      <style>{PICKER_CSS}</style>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="w-seg" role="group" aria-label={t.modeLabel}>
          {MODES.map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} disabled={spinning || rolling}>
              {t.modes[m]}
            </button>
          ))}
        </div>
        <button className="w-btn sm icon" aria-pressed={!muted} aria-label={muted ? t.unmute : t.mute} title={muted ? t.unmute : t.mute} onClick={() => setMuted(!muted)}>
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        {/* stage */}
        <div className="w-panel grid content-start gap-4">
          {mode === 'wheel' && (
            <>
              <Wheel items={enough ? items : ['?', '?']} rotation={rotation} duration={duration} spinning={spinning} winner={winner} sound={!muted} label={t.wheelLabel(items.length)} />
              <div className="flex justify-center">
                <button className="w-btn primary xl px-8 text-base" onClick={spin} disabled={spinning || !enough}>
                  <RotateCw /> {spinning ? t.spinning : t.spin}
                </button>
              </div>
              {result !== null && (
                <div className="relative grid justify-items-center gap-2 text-center">
                  {!reduced && <Burst seed={burst} />}
                  <div className="w-label mb-0">{t.result}</div>
                  <div
                    key={burst}
                    className="text-3xl font-bold break-words sm:text-4xl"
                    style={{
                      color: 'var(--text)',
                      textShadow: '0 0 calc(var(--glow) * 30px) var(--mag), 0 0 calc(var(--glow) * 60px) var(--cyan)',
                      animation: reduced ? undefined : 'pk-pop .5s ease-out',
                    }}
                  >
                    {result}
                  </div>
                  {!shared && (
                    <button
                      className="w-btn sm"
                      onClick={() => {
                        const list = items.filter((_, i) => i !== winner);
                        setDraft(list.join('\n'));
                        commit(list);
                      }}
                    >
                      <Trash2 /> {t.removeResult(result)}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {mode === 'dice' && (
            <>
              <div className="grid justify-items-center gap-2">
                <span className="w-label mb-0" id={`${uid}-dice`}>
                  {t.diceCount}
                </span>
                <div className="w-seg" role="group" aria-labelledby={`${uid}-dice`}>
                  {[1, 2, 3, 4, 5, 6].map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={diceCount === c}
                      disabled={rolling}
                      onClick={() => {
                        setDiceCount(c);
                        setDice(Array.from({ length: c }, (_, i) => (i % 6) + 1));
                        setRolled(false);
                      }}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex min-h-24 flex-wrap items-center justify-center gap-3 py-2">
                {dice.map((v, i) => (
                  <DieFace key={i} value={v} color={NEON[i % NEON.length]} rolling={rolling} reduced={reduced} />
                ))}
              </div>
              <div className="text-center">
                <div className="w-label mb-0">{t.total}</div>
                <div className="w-mono text-5xl font-bold tabular-nums" style={{ textShadow: rolled ? '0 0 calc(var(--glow) * 30px) var(--lime)' : undefined, opacity: rolling ? 0.4 : 1 }}>
                  {total}
                </div>
              </div>
              <div className="flex justify-center">
                <button className="w-btn primary xl px-8 text-base" onClick={roll} disabled={rolling}>
                  <Dices /> {t.roll}
                </button>
              </div>
            </>
          )}

          {mode === 'lots' && (
            <>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="w-label mb-0" id={`${uid}-n`}>
                  {t.drawCount}
                </span>
                <div className="flex items-center gap-2" role="group" aria-labelledby={`${uid}-n`}>
                  <button className="w-btn sm icon" aria-label={t.fewer} disabled={n <= 1} onClick={() => setDrawN(n - 1)}>
                    <Minus />
                  </button>
                  <input
                    className="w-input w-16 text-center tabular-nums"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={Math.max(1, items.length)}
                    value={n}
                    aria-labelledby={`${uid}-n`}
                    onChange={(e) => setDrawN(Number(e.target.value) || 1)}
                  />
                  <button className="w-btn sm icon" aria-label={t.more} disabled={n >= items.length} onClick={() => setDrawN(n + 1)}>
                    <Plus />
                  </button>
                </div>
              </div>
              <div className="flex justify-center">
                <button
                  className="w-btn primary xl px-8 text-base"
                  disabled={!enough}
                  onClick={() => {
                    setLots(drawLots(items, n));
                    setDrawSeq((s) => s + 1);
                  }}
                >
                  <Shuffle /> {t.draw}
                </button>
              </div>
              {lots && (
                <ol className="grid gap-2" key={drawSeq}>
                  {lots.map((item, i) => (
                    <li
                      key={i}
                      className="flex items-center gap-3 rounded-xl border px-4 py-3"
                      style={{
                        borderColor: `color-mix(in srgb, ${NEON[i % NEON.length]} 55%, var(--line))`,
                        boxShadow: i === 0 ? `0 0 calc(var(--glow) * 30px) -8px ${NEON[0]}` : undefined,
                        animation: reduced ? undefined : `pk-in .35s ease-out ${i * 0.12}s both`,
                      }}
                    >
                      <span className="w-mono w-10 shrink-0 text-sm font-bold" style={{ color: NEON[i % NEON.length] }}>
                        {t.place(i + 1)}
                      </span>
                      <span className="min-w-0 break-words font-semibold">{item}</span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}

          <p className="sr-only" aria-live="polite" role="status">
            {live}
          </p>
        </div>

        {/* items */}
        <div className="w-panel grid content-start gap-3">
          {shared && (
            <div className="rounded-xl border px-3 py-2 text-sm" style={{ borderColor: 'color-mix(in srgb, var(--cyan) 45%, var(--line))' }}>
              <p className="text-muted">{t.shared}</p>
              <button
                className="w-btn sm mt-2"
                onClick={() => {
                  setShared(null);
                  setDraft(saved.join('\n'));
                  clearShareParams();
                  setWinner(null);
                  setLots(null);
                }}
              >
                {t.useMine}
              </button>
            </div>
          )}
          <div>
            <label className="w-label" htmlFor={`${uid}-items`}>
              {t.items} · {t.itemsHint}
            </label>
            <textarea
              id={`${uid}-items`}
              className="w-textarea"
              style={{ minHeight: 220 }}
              value={draft}
              readOnly={spinning}
              onChange={(e) => {
                setDraft(e.target.value);
                commit(parseItems(e.target.value));
              }}
            />
            <p className="w-mono mt-1 text-xs" style={{ color: !enough || parsedCount > MAX_ITEMS ? 'var(--mag)' : 'var(--faint)' }} aria-live="polite">
              {!enough ? t.tooFew : parsedCount > MAX_ITEMS ? t.tooMany(parsedCount) : `${items.length} / ${MAX_ITEMS}`}
            </p>
          </div>
          <select
            className="w-select"
            value=""
            aria-label={t.presetLabel}
            disabled={spinning}
            onChange={(e) => {
              const p = PRESETS.find((x) => x.id === e.target.value);
              if (!p) return;
              const list = p.items[lang];
              setDraft(list.join('\n'));
              commit(list);
            }}
          >
            <option value="">{t.presets}</option>
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name[lang]}
              </option>
            ))}
          </select>
          <button className="w-btn" onClick={() => void shareLink()} disabled={!enough}>
            <Link2 /> {t.copyLink}
          </button>
        </div>
      </div>
      {toast}
    </div>
  );
}
