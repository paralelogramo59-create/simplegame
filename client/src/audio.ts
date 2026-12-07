/**
 * The shared synth: the audio graph every sound goes through and the one routine that turns a
 * Tone into Web Audio nodes. Sound effects and the music's drums both use it.
 *
 * Graph, per audio context: sounds -> master (a gentle compressor, so a pile of hits never
 * clips) -> speakers, and each sound may also send some of itself to a short "stone room"
 * reverb that feeds the master too.
 */

export interface Tone {
  /** A waveform, or filtered white noise. */
  wave: OscillatorType | 'noise';
  /** Start and end frequency, Hz (for noise: where the filter sits). */
  from: number;
  to: number;
  /** Seconds. */
  dur: number;
  /** Peak gain, 0..1. */
  vol: number;
  /** Seconds after the sound starts. */
  delay?: number;
  /** Seconds to reach the peak (default 5 ms: a click-free hard start). */
  attack?: number;
  /** A filter on this tone: lowpass by default for noise, none for waveforms. */
  filter?: BiquadFilterType;
  /** Filter cutoff start and end, Hz (waveforms only; noise uses from/to). */
  cut?: [number, number];
  /** Filter resonance. */
  q?: number;
  /** Soft-clip drive, 1 and up (grit for roars and impacts). */
  drive?: number;
  /** Share sent to the reverb, 0..1. */
  rev?: number;
  /** Vibrato depth in cents (a 6 Hz wobble). */
  vib?: number;
  /** A second oscillator this many cents apart, for a thicker tone. */
  spread?: number;
  /** Share of the tone that stays at its peak before fading (0: fade at once, like a pluck). */
  hold?: number;
}

export interface PlayOpts {
  /** Gain multiplier (the volume setting, a voice's level). */
  gain?: number;
  /** Pitch multiplier (random variation, a note's pitch). */
  pitch?: number;
  /** Stereo position, -1 left .. 1 right. */
  pan?: number;
  /** Where the reverb share goes (default: the shared reverb). Music sends through its own fader, so a fade takes the echo too. */
  send?: AudioNode;
}

interface Graph {
  master: GainNode;
  reverb: GainNode;
}

const graphs = new WeakMap<BaseAudioContext, Graph>();
let noise: { ctx: BaseAudioContext; buf: AudioBuffer } | null = null;
const curves = new Map<number, Float32Array>();

/** The master input and the reverb input of this context, built once. */
export function audioGraph(ctx: BaseAudioContext): Graph {
  let g = graphs.get(ctx);
  if (g) return g;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  comp.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(comp);
  const reverb = ctx.createGain();
  reverb.gain.value = 0.5;
  const conv = ctx.createConvolver();
  conv.buffer = stoneRoom(ctx);
  // Dark reverb: the tail loses its highs, like stone walls.
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 3200;
  reverb.connect(conv).connect(tone).connect(master);
  g = { master, reverb };
  graphs.set(ctx, g);
  return g;
}

/** A 1.4 s impulse: decaying stereo noise with a few early echoes off near walls. */
function stoneRoom(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 1.4);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / 1.4, 2.2) * 0.5;
    }
    for (const [at, amp] of [[0.023, 0.5], [0.041, 0.35], [0.067, 0.25]]) d[Math.floor((at + ch * 0.007) * ctx.sampleRate)] += amp;
  }
  return buf;
}

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.ctx === ctx) return noise.buf;
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = { ctx, buf };
  return buf;
}

function driveCurve(amount: number): Float32Array {
  const key = Math.round(amount * 10);
  let c = curves.get(key);
  if (c) return c;
  c = new Float32Array(1024);
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1;
    c[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  curves.set(key, c);
  return c;
}

const pos = (v: number) => Math.max(0.0001, v);

/**
 * Schedules one tone at `at` (context seconds) into `out`, with its reverb share into the
 * context's reverb. Nodes stop and are let go when the tone ends.
 */
export function renderTone(ctx: BaseAudioContext, out: AudioNode, t: Tone, at: number, opts: PlayOpts = {}): void {
  const start = at + (t.delay ?? 0);
  const end = start + t.dur;
  const pitch = opts.pitch ?? 1;
  const peak = pos(t.vol * (opts.gain ?? 1));
  const attack = Math.min(t.attack ?? 0.005, t.dur * 0.9);

  const amp = ctx.createGain();
  // Silent from the start: before its first scheduled value a gain is 1, and a source can
  // begin a sample early, which would let one full-scale sample (a click) through.
  amp.gain.value = 0;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(peak, start + attack);
  if (t.hold) amp.gain.setValueAtTime(peak, start + Math.max(attack, t.hold * t.dur));
  amp.gain.exponentialRampToValueAtTime(0.0001, end);

  // Drive works on the full-scale source, before the envelope sets the level.
  let pre: AudioNode = amp;
  if (t.drive && t.drive > 1) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = driveCurve(t.drive) as Float32Array<ArrayBuffer>;
    shaper.connect(amp);
    pre = shaper;
  }
  let tail: AudioNode = amp;
  if (opts.pan && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, opts.pan));
    tail.connect(p);
    tail = p;
  }
  tail.connect(out);
  if (t.rev) {
    const send = ctx.createGain();
    send.gain.value = t.rev;
    tail.connect(send).connect(opts.send ?? audioGraph(ctx).reverb);
  }

  const sources: AudioScheduledSourceNode[] = [];
  let head: AudioNode = pre;
  const filterType = t.filter ?? (t.wave === 'noise' ? 'lowpass' : undefined);
  if (filterType) {
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    const [a, b] = t.wave === 'noise' ? [t.from, t.to] : (t.cut ?? [t.from * 4, t.to * 4]);
    f.frequency.setValueAtTime(pos(a * pitch), start);
    f.frequency.exponentialRampToValueAtTime(pos(b * pitch), end);
    if (t.q !== undefined) f.Q.value = t.q;
    f.connect(pre);
    head = f;
  }
  if (t.wave === 'noise') {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    // Looped, so a long noise never runs out; started somewhere random, so repeats differ.
    src.loop = true;
    src.connect(head);
    src.start(start, Math.random() * 0.5);
    sources.push(src);
  } else {
    for (const cents of t.spread ? [-t.spread / 2, t.spread / 2] : [0]) {
      const osc = ctx.createOscillator();
      osc.type = t.wave;
      osc.detune.value = cents;
      osc.frequency.setValueAtTime(pos(t.from * pitch), start);
      osc.frequency.exponentialRampToValueAtTime(pos(t.to * pitch), end);
      if (t.vib) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 6;
        const depth = ctx.createGain();
        depth.gain.value = t.vib;
        lfo.connect(depth).connect(osc.detune);
        lfo.start(start);
        sources.push(lfo);
      }
      osc.connect(head);
      osc.start(start);
      sources.push(osc);
    }
  }
  for (const s of sources) s.stop(end + 0.03);
  // Let the graph go once the last source is done (the reverb tail lives in the convolver).
  sources[0].onended = () => { try { amp.disconnect(); tail.disconnect(); } catch { /* already gone */ } };
}
