// Background music: a round button fixed to the corner of every page. Hovering slides a small console out of it
// (title, previous, play/pause, next); clicking it opens the full panel (seek, volume, playlist).
// Lives in Layout, so playback continues while moving between pages.
//
// Music starts by itself when the site opens, unless the visitor stopped it last time (remembered in localStorage).
// Browsers only allow sound after an interaction, so when the first attempt is refused it starts on the first
// click / key press anywhere on the page.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { useI18n } from '@/app/providers';
import { tracks } from '../../content/music';

const KEY = 'deian:music';
const PEEK_MS = 2800;

interface Saved {
  i: number;
  vol: number;
  /** the visitor paused the music: do not start it again on the next visit */
  off: boolean;
}

function loadSaved(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof Saved, unknown>>;
    const i = typeof s.i === 'number' && Number.isInteger(s.i) && s.i >= 0 && s.i < tracks.length ? s.i : 0;
    const vol = typeof s.vol === 'number' && s.vol >= 0 && s.vol <= 1 ? s.vol : 0.6;
    return { i, vol, off: s.off === true };
  } catch {
    return { i: 0, vol: 0.6, off: false };
  }
}

const Eq = () => (
  <i className="mp-eq" aria-hidden="true">
    <b />
    <b />
    <b />
  </i>
);

const clock = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

export function MusicPlayer() {
  const { t, lang } = useI18n();
  const [saved] = useState(loadSaved);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(saved.i);
  const [volume, setVolume] = useState(saved.vol);
  const [muted, setMuted] = useState(false);
  const [off, setOff] = useState(saved.off);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [failed, setFailed] = useState(false);
  // the console shows itself once when the music starts on its own, then slides away like after a hover
  const [peek, setPeek] = useState(!saved.off && tracks.length > 0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef(index);
  indexRef.current = index;
  const errors = useRef(0);
  const level = useRef({ volume, muted });
  level.current = { volume, muted };

  /** Load (if needed) and play track i. Resolves to false when the browser refused to start (no interaction yet). */
  const start = useCallback((i: number): Promise<boolean> => {
    let a = audioRef.current;
    if (!a) {
      a = audioRef.current = new Audio();
      a.preload = 'metadata';
      a.addEventListener('play', () => setPlaying(true));
      a.addEventListener('pause', () => setPlaying(false));
      a.addEventListener('timeupdate', () => setTime(a!.currentTime));
      a.addEventListener('durationchange', () => setDur(a!.duration));
      a.addEventListener('playing', () => {
        errors.current = 0;
        setFailed(false);
      });
      a.addEventListener('ended', () => void start((indexRef.current + 1) % tracks.length));
      a.addEventListener('error', () => {
        // a missing file must not stop the music: try the next one, give up after a full round
        if (++errors.current < tracks.length) void start((indexRef.current + 1) % tracks.length);
        else {
          setFailed(true);
          setPlaying(false);
        }
      });
    }
    const src = new URL(tracks[i].src, location.href).href;
    if (a.src !== src) {
      a.src = src;
      setTime(0);
      setDur(0);
    }
    a.volume = level.current.volume;
    a.muted = level.current.muted;
    setIndex(i);
    return a.play().then(
      () => true,
      () => {
        setPlaying(false);
        return false;
      },
    );
  }, []);

  // ---- the visitor's own actions (these decide whether the music starts by itself next time)
  const toggle = () => {
    const a = audioRef.current;
    if (a && !a.paused) {
      a.pause();
      setOff(true);
    } else {
      setOff(false);
      void start(index);
    }
  };
  const choose = (i: number) => {
    setOff(false);
    void start((i + tracks.length) % tracks.length);
  };

  // ---- start by itself when the site opens
  useEffect(() => {
    if (saved.off || !tracks.length) return;
    let hide = window.setTimeout(() => setPeek(false), PEEK_MS);
    let waiting = false;
    const events = ['click', 'keydown', 'touchend'] as const;
    const onFirst = (e: Event) => {
      if (rootRef.current?.contains(e.target as Node)) return stop(); // the visitor went for the player: leave it to them
      stop();
      void start(indexRef.current).then((ok) => {
        if (!ok) return;
        setPeek(true);
        window.clearTimeout(hide);
        hide = window.setTimeout(() => setPeek(false), PEEK_MS);
      });
    };
    const stop = () => {
      if (!waiting) return;
      waiting = false;
      events.forEach((n) => document.removeEventListener(n, onFirst, true));
    };
    void start(saved.i).then((ok) => {
      if (ok || audioRef.current?.paused === false) return;
      waiting = true;
      events.forEach((n) => document.addEventListener(n, onFirst, true));
    });
    return () => {
      window.clearTimeout(hide);
      stop();
    };
  }, [saved, start]);

  // volume + remember the choices
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = muted;
    }
  }, [volume, muted]);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ i: index, vol: volume, off } satisfies Saved));
    } catch {
      /* private mode */
    }
  }, [index, volume, off]);

  // a video on the page starts with sound → step aside
  useEffect(() => {
    const on = (e: Event) => {
      const v = e.target;
      if (v instanceof HTMLVideoElement && !v.muted) audioRef.current?.pause();
    };
    document.addEventListener('play', on, true);
    return () => document.removeEventListener('play', on, true);
  }, []);

  // close the panel with Escape or a click outside
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const down = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', down);
    };
  }, [open]);

  // lock-screen / headset controls
  const track = tracks[index];
  const title = track ? (typeof track.title === 'string' ? track.title : track.title[lang]) : '';
  useEffect(() => {
    if (!('mediaSession' in navigator) || !playing || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist: track.by ?? 'DeiAn',
      album: t.music.label,
      artwork: track.cover ? [{ src: track.cover, sizes: '360x360', type: 'image/webp' }] : [],
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => void start((indexRef.current - 1 + tracks.length) % tracks.length));
    navigator.mediaSession.setActionHandler('nexttrack', () => void start((indexRef.current + 1) % tracks.length));
  }, [playing, track, title, t.music.label, start]);

  useEffect(() => () => audioRef.current?.pause(), []);

  if (!track) return null;

  const playButton = (cls: string) => (
    <button type="button" className={cls} onClick={toggle} aria-label={playing ? t.music.pause : t.music.play}>
      {playing ? <Pause /> : <Play />}
    </button>
  );

  return (
    <div className={`mp${open ? ' open' : ''}${playing ? ' playing' : ''}${peek ? ' peek' : ''}`} ref={rootRef}>
      {open && (
        <section className="mp-panel" aria-label={t.music.label}>
          <header className="mp-head">
            <span>{t.music.label}</span>
            <button type="button" className="mp-ic" onClick={() => setOpen(false)} aria-label={t.common.close}>
              <X />
            </button>
          </header>

          <div className="mp-now">
            {track.cover ? <img className="mp-cover" src={track.cover} alt="" width={52} height={52} /> : <span className="mp-disc" aria-hidden="true" />}
            <div className="mp-meta">
              <b>{title}</b>
              <small>{failed ? t.music.error : (track.by ?? '')}</small>
            </div>
          </div>

          <div className="mp-seek">
            <input
              type="range"
              min={0}
              max={dur || 1}
              step={0.1}
              value={Math.min(time, dur || 1)}
              disabled={!dur}
              onChange={(e) => {
                if (audioRef.current) audioRef.current.currentTime = Number(e.target.value);
              }}
              aria-label={t.music.seek}
              aria-valuetext={`${clock(time)} / ${clock(dur)}`}
            />
            <span>{clock(time)}</span>
            <span>{clock(dur)}</span>
          </div>

          <div className="mp-ctl">
            <button type="button" className="mp-ic" onClick={() => choose(index - 1)} aria-label={t.music.prev}>
              <SkipBack />
            </button>
            {playButton('mp-play')}
            <button type="button" className="mp-ic" onClick={() => choose(index + 1)} aria-label={t.music.next}>
              <SkipForward />
            </button>
          </div>

          <div className="mp-vol">
            <button type="button" className="mp-ic" onClick={() => setMuted((m) => !m)} aria-label={muted ? t.music.unmute : t.music.mute} aria-pressed={muted}>
              {muted || volume === 0 ? <VolumeX /> : <Volume2 />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setMuted(false);
                setVolume(Number(e.target.value));
              }}
              aria-label={t.music.volume}
            />
          </div>

          <ol className="mp-list" aria-label={t.music.playlist}>
            {tracks.map((tr, i) => (
              <li key={tr.src}>
                <button type="button" className={i === index ? 'on' : undefined} onClick={() => choose(i)} aria-current={i === index ? 'true' : undefined}>
                  <span className="n">{i === index && playing ? <Eq /> : String(i + 1).padStart(2, '0')}</span>
                  {tr.cover ? <img className="c" src={tr.cover} alt="" width={30} height={30} loading="lazy" /> : <span className="c none" aria-hidden="true" />}
                  <span className="t">{typeof tr.title === 'string' ? tr.title : tr.title[lang]}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mp-bar">
        {/* slides out on hover / keyboard focus; with the panel open the same controls are up there */}
        {!open && (
          <div className="mp-console">
            <div className="mp-console-in">
              <span className="mp-title">{title}</span>
              <button type="button" className="mp-ic" onClick={() => choose(index - 1)} aria-label={t.music.prev}>
                <SkipBack />
              </button>
              {playButton('mp-ic')}
              <button type="button" className="mp-ic" onClick={() => choose(index + 1)} aria-label={t.music.next}>
                <SkipForward />
              </button>
            </div>
          </div>
        )}
        <button
          type="button"
          className={`mp-fab${track.cover ? ' has-cover' : ''}`}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={playing ? `${t.music.label} · ${title}` : t.music.label}
          title={t.music.label}
        >
          {/* the current cover turns like a record while it plays */}
          {track.cover && <img className="mp-fab-cover" src={track.cover} alt="" />}
          <span className="mp-fab-ic">{playing ? <Eq /> : <Music2 />}</span>
        </button>
      </div>
    </div>
  );
}
