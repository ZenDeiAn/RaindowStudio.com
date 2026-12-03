// Ambient noise mixer, fully synthesized with WebAudio (no audio files).
// Each channel = looping noise buffer → (filters) → channel gain → master gain → speakers.

export const CHANNELS = ['rain', 'white', 'pink', 'brown'] as const;
export type Channel = (typeof CHANNELS)[number];
export type Volumes = Record<Channel, number>;

export const DEFAULT_VOLUMES: Volumes = { rain: 0.6, white: 0, pink: 0, brown: 0 };

/** Slider value 0..1 → gain (squared for a more natural loudness curve). */
export const volumeToGain = (v: number) => {
  const c = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
  return c * c;
};

const SECONDS = 6;

/** Tiny deterministic PRNG so buffers are generated without Math.random bias across channels. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fill(ac: BaseAudioContext, gen: (out: Float32Array, rate: number, rand: () => number) => void, seed: number): AudioBuffer {
  const len = Math.floor(ac.sampleRate * SECONDS);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) gen(buf.getChannelData(ch), ac.sampleRate, rng(seed + ch * 7919));
  // short cross-fade at the loop point so the loop does not click
  const fade = Math.floor(ac.sampleRate * 0.05);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < fade; i++) {
      const a = i / fade;
      d[i] = d[i] * a + d[len - fade + i] * (1 - a);
    }
  }
  return buf;
}

const white = (out: Float32Array, _r: number, rand: () => number) => {
  for (let i = 0; i < out.length; i++) out[i] = (rand() * 2 - 1) * 0.35;
};

const pink = (out: Float32Array, _r: number, rand: () => number) => {
  // Paul Kellet's refined pink-noise filter
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < out.length; i++) {
    const w = rand() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.1;
    b6 = w * 0.115926;
  }
};

const brown = (out: Float32Array, _r: number, rand: () => number) => {
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    last = (last + 0.02 * (rand() * 2 - 1)) / 1.02;
    out[i] = last * 3.2;
  }
};

/** Pink-ish bed + randomly placed droplet "ticks" (short decaying sine chirps). */
const rain = (out: Float32Array, rate: number, rand: () => number) => {
  pink(out, rate, rand);
  for (let i = 0; i < out.length; i++) out[i] *= 0.7;
  const drops = Math.floor((out.length / rate) * 38);
  for (let k = 0; k < drops; k++) {
    const at = Math.floor(rand() * out.length);
    const amp = 0.04 + rand() * rand() * 0.22;
    const f0 = 1800 + rand() * 3200;
    const tau = 0.002 + rand() * 0.008;
    const len = Math.min(out.length - at, Math.floor(rate * tau * 6));
    for (let j = 0; j < len; j++) {
      const t = j / rate;
      const f = f0 * (1 - 0.35 * (j / len));
      out[at + j] += amp * Math.exp(-t / tau) * Math.sin(2 * Math.PI * f * t);
    }
  }
};

const GENERATORS: Record<Channel, typeof white> = { rain, white, pink, brown };
const SEEDS: Record<Channel, number> = { rain: 11, white: 23, pink: 37, brown: 41 };

export class NoiseMixer {
  private ac: AudioContext;
  private master: GainNode;
  private gains = new Map<Channel, GainNode>();
  private sources: AudioBufferSourceNode[] = [];
  private extra: AudioNode[] = [];
  private modTimer: number | undefined;
  private stopTimer: number | undefined;
  private static buffers = new WeakMap<BaseAudioContext, Partial<Record<Channel, AudioBuffer>>>();
  playing = false;

  constructor(ac: AudioContext) {
    this.ac = ac;
    this.master = ac.createGain();
    this.master.gain.value = 0;
    this.master.connect(ac.destination);
  }

  private buffer(ch: Channel): AudioBuffer {
    let cache = NoiseMixer.buffers.get(this.ac);
    if (!cache) NoiseMixer.buffers.set(this.ac, (cache = {}));
    return (cache[ch] ??= fill(this.ac, GENERATORS[ch], SEEDS[ch]));
  }

  start(volumes: Volumes) {
    if (this.playing) return;
    window.clearTimeout(this.stopTimer);
    this.teardown();
    const ac = this.ac;
    const now = ac.currentTime;
    for (const ch of CHANNELS) {
      const src = ac.createBufferSource();
      src.buffer = this.buffer(ch);
      src.loop = true;
      const g = ac.createGain();
      g.gain.value = volumeToGain(volumes[ch]);
      let tail: AudioNode = src;
      if (ch === 'rain') {
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 280;
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 7500;
        const mod = ac.createGain(); // gentle random swelling of the shower
        mod.gain.value = 0.9;
        src.connect(hp).connect(lp).connect(mod);
        tail = mod;
        this.extra.push(hp, lp, mod);
        this.modTimer = window.setInterval(() => {
          mod.gain.setTargetAtTime(0.7 + Math.random() * 0.35, this.ac.currentTime, 0.8);
        }, 900);
      }
      tail.connect(g).connect(this.master);
      // random offsets so channels do not loop in sync
      src.start(now, Math.random() * SECONDS);
      this.sources.push(src);
      this.gains.set(ch, g);
    }
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(1, now + 0.6);
    this.playing = true;
  }

  setVolume(ch: Channel, v: number) {
    const g = this.gains.get(ch);
    if (g) g.gain.setTargetAtTime(volumeToGain(v), this.ac.currentTime, 0.05);
  }

  /** Fade out, then release the nodes. `immediate` for unmount. */
  stop(immediate = false) {
    if (!this.playing) return;
    this.playing = false;
    const now = this.ac.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    if (immediate) {
      this.master.gain.value = 0;
      this.teardown();
      return;
    }
    this.master.gain.linearRampToValueAtTime(0, now + 0.35);
    this.stopTimer = window.setTimeout(() => this.teardown(), 400);
  }

  private teardown() {
    window.clearInterval(this.modTimer);
    this.modTimer = undefined;
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
      s.disconnect();
    }
    for (const n of this.extra) n.disconnect();
    for (const g of this.gains.values()) g.disconnect();
    this.sources = [];
    this.extra = [];
    this.gains.clear();
  }

  dispose() {
    window.clearTimeout(this.stopTimer);
    this.playing = true; // force stop path
    this.stop(true);
    this.master.disconnect();
  }
}
