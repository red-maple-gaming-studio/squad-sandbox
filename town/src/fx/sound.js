// All sound for the market town, synthesised with the Web Audio API. No audio files, no libraries.
//
// Layout of this file:
//   1. small maths + scheduling helpers (env, tone, burst, swell ...)
//   2. RECIPES: the table of one-shots (steel, anvil, mugs, hooves ...)
//   3. bakers: the ambient beds are computed once into looping AudioBuffers
//   4. buildEngine(ctx): master chain, beds, voices, spatialisation
//   5. createSound(): the public, always-safe wrapper   +   renderOffline() for tests
//
// Recipes ported from the Unity version (Fx/Sfx.cs) keep its partials and decay times.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);
const white = () => Math.random() * 2 - 1;

const MAX_VOICES = 16;      // one-shot polyphony
const MASTER_LEVEL = 0.8;
const BED_RATE = 22050;     // beds are baked at half rate: nothing in them lives above 10 kHz
const LOOP_FADE = 0.5;      // seconds of tail cross-faded into the head of a looping bed

/* ------------------------------------------------------------------------------------------
 * 1. helpers
 * ---------------------------------------------------------------------------------------- */

const noiseCache = new WeakMap();

/** Two seconds of white noise, made once per context and shared by every burst. */
function noiseBuffer(ctx) {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = white();
    noiseCache.set(ctx, buf);
  }
  return buf;
}

/** A looping noise source starting at a random place in the shared buffer. */
function noiseSource(ctx, t, stopAt) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  src.start(t, Math.random() * 1.9);
  src.stop(stopAt);
  return src;
}

/** Percussive envelope: linear attack, exponential decay (time constant `decay`). Returns the time it is silent. */
function env(param, t, attack, decay, peak = 1) {
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.setTargetAtTime(0, t + attack, decay);
  return t + attack + decay * 7;
}

/** Oscillator with a percussive envelope. o: { f, f2, glide, type, a, d, g } */
function tone(ctx, out, t, o) {
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.1));
  const amp = ctx.createGain();
  const end = env(amp.gain, t, o.a ?? 0.001, o.d ?? 0.1, o.g ?? 1);
  osc.connect(amp).connect(out);
  osc.start(t);
  osc.stop(end);
}

function filterNode(ctx, type, f, q) {
  const flt = ctx.createBiquadFilter();
  flt.type = type;
  flt.frequency.value = f;
  flt.Q.value = q;
  return flt;
}

/** Filtered noise with a percussive envelope. o: { type, f, f2, glide, q, a, d, g } */
function burst(ctx, out, t, o) {
  const amp = ctx.createGain();
  const end = env(amp.gain, t, o.a ?? 0.001, o.d ?? 0.05, o.g ?? 1);
  const flt = filterNode(ctx, o.type || 'lowpass', o.f ?? 1000, o.q ?? 0.7);
  if (o.f2) {
    flt.frequency.setValueAtTime(o.f ?? 1000, t);
    flt.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.1));
  }
  noiseSource(ctx, t, end).connect(flt).connect(amp).connect(out);
}

const HANN = new Float32Array(65);
for (let i = 0; i < HANN.length; i++) HANN[i] = 0.5 - 0.5 * Math.cos((TAU * i) / (HANN.length - 1));

/** Filtered noise that swells and dies away (bell-shaped). o: { type, f, fMid, f2, q, dur, g }. Returns the gain node's input chain end. */
function swell(ctx, out, t, o) {
  const amp = ctx.createGain();
  const curve = new Float32Array(HANN.length);
  for (let i = 0; i < curve.length; i++) curve[i] = HANN[i] * (o.g ?? 1);
  amp.gain.setValueAtTime(0, t);
  amp.gain.setValueCurveAtTime(curve, t, o.dur);
  const flt = filterNode(ctx, o.type || 'bandpass', o.f, o.q ?? 1);
  if (o.fMid) {
    flt.frequency.setValueAtTime(o.f, t);
    flt.frequency.exponentialRampToValueAtTime(o.fMid, t + o.dur * 0.45);
    flt.frequency.exponentialRampToValueAtTime(o.f2 ?? o.f, t + o.dur);
  }
  noiseSource(ctx, t, t + o.dur + 0.02).connect(flt).connect(amp).connect(out);
  return flt;
}

/** A struck-metal cluster: partials = [[ratio, gain, decay], ...] over a base frequency. */
function ring(ctx, out, t, base, partials, g = 1) {
  for (const [ratio, gain, decay] of partials) tone(ctx, out, t, { f: base * ratio, d: decay, g: gain * g });
}

/* ------------------------------------------------------------------------------------------
 * 2. one-shot recipes
 *    make(ctx, out, t, p): schedule everything from time t into `out`; p is the pitch factor.
 *    `level` balances the recipes against each other, `dur` is how long the voice lives.
 * ---------------------------------------------------------------------------------------- */

/** Deep thump used by the hammer and the armoured knee. */
function thump(ctx, out, t, p, g) {
  tone(ctx, out, t, { f: 85 * p, f2: 42 * p, glide: 0.16, a: 0.002, d: 0.16, g: 1.1 * g });
  burst(ctx, out, t, { f: 360, a: 0.001, d: 0.09, g: 3.2 * g });
  burst(ctx, out, t, { type: 'highpass', f: 1500, a: 0.0005, d: 0.01, g: 0.3 * g });
}

/** One "ha ha ha" voice of the chuckle: a buzz through two fixed vowel formants, pulsed. */
function chuckleVoice(ctx, out, t, p, g) {
  const pitch = rand(115, 250) * p;
  const rate = rand(4.6, 6.2);
  const count = 3 + Math.floor(Math.random() * 4);
  const end = t + count / rate + 0.3;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const breath = ctx.createGain();
  breath.gain.value = 0.35;
  noiseSource(ctx, t, end).connect(filterNode(ctx, 'lowpass', 2500, 0.5)).connect(breath);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, t);
  const f1 = filterNode(ctx, 'bandpass', rand(600, 850), 5);
  const f2 = filterNode(ctx, 'bandpass', rand(1050, 1500), 7);
  osc.connect(f1); osc.connect(f2); breath.connect(f1); breath.connect(f2);
  f1.connect(amp); f2.connect(amp); amp.connect(out);
  for (let k = 0; k < count; k++) {
    const tk = t + (k + rand(0, 0.16)) / rate;
    const f = pitch * (1 - 0.045 * k) * rand(0.97, 1.03);
    osc.frequency.setValueAtTime(f * 1.08, tk);
    osc.frequency.linearRampToValueAtTime(f * 0.9, tk + 0.12);
    amp.gain.setValueAtTime(0, tk);
    amp.gain.linearRampToValueAtTime(g * (1 - (0.7 * k) / count), tk + 0.02);
    amp.gain.setTargetAtTime(0, tk + 0.03, 0.035);
  }
  osc.start(t);
  osc.stop(end);
}

const RECIPES = {
  /** Sword on steel: bright inharmonic ring (Unity "clang"). */
  steel: {
    level: 0.34, dur: 2.2,
    make(ctx, out, t, p) {
      const b = 1180 * p;
      ring(ctx, out, t, b, [[1, 0.5, 0.32], [2.76, 0.34, 0.26], [5.4, 0.2, 0.1], [0.63, 0.25, 0.3], [1.012, 0.2, 0.28]]);
      burst(ctx, out, t, { type: 'highpass', f: 2500, d: 0.012, g: 0.6 });
    },
  },
  /** Blow on a wooden shield: boxy knock with a short body. */
  shieldWood: {
    level: 0.5, dur: 0.7,
    make(ctx, out, t, p) {
      burst(ctx, out, t, { f: 850 * p, d: 0.05, g: 2.4 });
      tone(ctx, out, t, { f: 150 * p, a: 0.002, d: 0.09, g: 0.9 });
      tone(ctx, out, t, { f: 410 * p, d: 0.05, g: 0.3 });
    },
  },
  /** War hammer on cobbles: thud, crack, then debris skittering away. */
  hammerStone: {
    level: 0.62, dur: 1.4,
    make(ctx, out, t, p) {
      thump(ctx, out, t, p, 1);
      burst(ctx, out, t + 0.004, { type: 'bandpass', f: 2300 * p, q: 1.2, d: 0.028, g: 1.5 });
      const chips = 6 + Math.floor(Math.random() * 4);
      for (let i = 0; i < chips; i++) {
        const dt = 0.05 + Math.pow(Math.random(), 1.6) * 0.6;
        burst(ctx, out, t + dt, { type: 'bandpass', f: rand(1400, 4200), q: 3, d: rand(0.008, 0.02), g: rand(0.25, 0.8) * (1 - dt) });
      }
    },
  },
  /** Heavy blow on plate: dull, damped clang over a body thump. */
  hammerArmor: {
    level: 0.5, dur: 1.2,
    make(ctx, out, t, p) {
      tone(ctx, out, t, { f: 120 * p, f2: 70 * p, glide: 0.12, a: 0.002, d: 0.12, g: 1 });
      ring(ctx, out, t, 310 * p, [[1, 0.5, 0.14], [1.69, 0.4, 0.11], [2.73, 0.3, 0.09], [4.07, 0.18, 0.06], [6.1, 0.08, 0.04]]);
      burst(ctx, out, t, { f: 1300, d: 0.03, g: 1.6 });
    },
  },
  /** Weapon sweeping through air (Unity "whoosh": band noise under a bell curve). */
  whoosh: {
    level: 0.5, dur: 0.6,
    make(ctx, out, t, p) {
      const dur = rand(0.38, 0.5);
      swell(ctx, out, t, { f: 500 * p, fMid: rand(1400, 1900) * p, f2: 650 * p, q: 1.1, dur, g: 1.4 });
    },
  },
  /** Armoured knee hitting the ground: thump, plate rattle, a scuff of grit. */
  thudKnee: {
    level: 0.5, dur: 0.9,
    make(ctx, out, t, p) {
      thump(ctx, out, t, p * 0.9, 0.8);
      tone(ctx, out, t + 0.012, { f: 1730 * p, d: 0.035, g: 0.1 });
      tone(ctx, out, t + 0.03, { f: 2610 * p, d: 0.03, g: 0.07 });
      burst(ctx, out, t + 0.01, { type: 'bandpass', f: 3000, q: 2, d: 0.02, g: 0.5 });
      burst(ctx, out, t + 0.04, { f: 2000, a: 0.02, d: 0.09, g: 0.25 });
    },
  },
  /** Mug set down on a table (Unity "knock"), sometimes with a tiny second settle. */
  mugDown: {
    level: 0.4, dur: 0.5,
    make(ctx, out, t, p) {
      burst(ctx, out, t, { f: 1400 * p, a: 0.0005, d: 0.02, g: 2 });
      tone(ctx, out, t, { f: 210 * p, d: 0.05, g: 0.7 });
      if (Math.random() < 0.5) burst(ctx, out, t + rand(0.05, 0.08), { f: 1700 * p, a: 0.0005, d: 0.012, g: 0.6 });
    },
  },
  /** Mugs meeting in a toast: two or three dull pewter clinks a few hundredths apart. */
  mugClink: {
    level: 0.36, dur: 0.8,
    make(ctx, out, t, p) {
      const hits = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < hits; i++) {
        const ti = t + i * rand(0.03, 0.07);
        const b = 1650 * p * rand(0.9, 1.12);
        ring(ctx, out, ti, b, [[1, 0.45, 0.075], [1.54, 0.3, 0.06], [2.18, 0.15, 0.04]], i ? 0.7 : 1);
        burst(ctx, out, ti, { f: 1100, a: 0.0005, d: 0.012, g: 0.9 });
        tone(ctx, out, ti, { f: 260 * p, d: 0.03, g: 0.25 });
      }
    },
  },
  /** A short group chuckle: several pulsed vowel-ish voices, never words. */
  laugh: {
    level: 0.42, dur: 1.9,
    make(ctx, out, t, p) {
      const voices = 3 + Math.floor(Math.random() * 2);
      for (let v = 0; v < voices; v++) chuckleVoice(ctx, out, t + v * rand(0.04, 0.16), p, rand(0.6, 1));
    },
  },
  /** Smith's hammer on the anvil (Unity "anvil"), with a light rebound tap. */
  anvil: {
    level: 0.3, dur: 2.6,
    make(ctx, out, t, p) {
      const b = 1890 * p;
      ring(ctx, out, t, b, [[1, 0.5, 0.4], [1.56, 0.3, 0.3], [2.33, 0.16, 0.18]]);
      burst(ctx, out, t, { type: 'highpass', f: 3000, d: 0.006, g: 0.5 });
      tone(ctx, out, t, { f: 190, d: 0.03, g: 0.4 });
      if (Math.random() < 0.6) ring(ctx, out, t + rand(0.1, 0.14), b * 1.004, [[1, 0.5, 0.2], [1.56, 0.3, 0.15]], 0.3);
    },
  },
  /** Carpenter's saw: a push and a pull stroke of rasping band noise. */
  saw: {
    level: 0.3, dur: 0.95,
    make(ctx, out, t, p) {
      for (let s = 0; s < 2; s++) {
        const ts = t + s * rand(0.4, 0.46);
        const dur = rand(0.3, 0.36);
        const teeth = ctx.createGain();
        teeth.gain.value = 0.55;
        const lfo = ctx.createOscillator();
        lfo.type = 'sawtooth';
        lfo.frequency.value = (s ? 58 : 46) * p * rand(0.92, 1.08);
        const depth = ctx.createGain();
        depth.gain.value = 0.45;
        lfo.connect(depth).connect(teeth.gain);
        lfo.start(ts);
        lfo.stop(ts + dur + 0.02);
        swell(ctx, teeth, ts, { f: (s ? 2300 : 1700) * p, q: 1.4, dur, g: 2.2 });
        teeth.connect(out);
      }
    },
  },
  /** Axe biting into a log (Unity "chop") with a low thunk underneath. */
  chop: {
    level: 0.46, dur: 0.6,
    make(ctx, out, t, p) {
      burst(ctx, out, t, { f: 2400 * p, a: 0.0005, d: 0.03, g: 1.5 });
      tone(ctx, out, t, { f: 320 * p, d: 0.04, g: 0.5 });
      tone(ctx, out, t, { f: 115 * p, a: 0.002, d: 0.07, g: 0.8 });
      burst(ctx, out, t + 0.02, { type: 'bandpass', f: 3200, q: 2, d: 0.015, g: 0.5 });
    },
  },
  /** Wooden wheels on cobbles: ~2.3 s with soft ends, so retriggering every 2 s overlaps into a loop. */
  cartRoll: {
    level: 0.22, dur: 2.5,
    make(ctx, out, t, p) {
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(1, t + 0.3);
      amp.gain.setValueAtTime(1, t + 2.0);
      amp.gain.linearRampToValueAtTime(0, t + 2.3);
      const rumble = ctx.createGain();
      rumble.gain.value = 5;
      noiseSource(ctx, t, t + 2.35).connect(filterNode(ctx, 'lowpass', 170 * p, 0.6)).connect(rumble).connect(amp);
      const grit = ctx.createGain();
      grit.gain.value = 0.5;
      noiseSource(ctx, t, t + 2.35).connect(filterNode(ctx, 'bandpass', 900 * p, 0.8)).connect(grit).connect(amp);
      const bumps = 15;
      for (let i = 0; i < bumps; i++) {
        const tb = t + 0.05 + (i + rand(-0.35, 0.35)) * (2.2 / bumps);
        burst(ctx, amp, tb, { f: rand(350, 800) * p, d: rand(0.014, 0.024), g: rand(0.8, 2) });
        if (i % 3 === 0) tone(ctx, amp, tb, { f: rand(140, 190) * p, d: 0.03, g: 0.4 });
      }
      amp.connect(out);
    },
  },
  /** A single hoof on stone: caller triggers one per footfall. */
  hoof: {
    level: 0.4, dur: 0.4,
    make(ctx, out, t, p) {
      burst(ctx, out, t, { type: 'bandpass', f: 950 * p, q: 3, a: 0.0005, d: 0.022, g: 3 });
      tone(ctx, out, t, { f: 520 * p, f2: 380 * p, glide: 0.03, d: 0.025, g: 0.5 });
      tone(ctx, out, t, { f: 130 * p, d: 0.03, g: 0.4 });
    },
  },
  /** Pigeons scattering: two overlapping bursts of quickening flaps. */
  wingFlap: {
    level: 0.32, dur: 1.3,
    make(ctx, out, t, p) {
      for (let layer = 0; layer < 2; layer++) {
        const amp = ctx.createGain();
        amp.gain.setValueAtTime(0, t);
        const flaps = 8 + Math.floor(Math.random() * 4);
        let tf = t + layer * rand(0.02, 0.06);
        let gap = rand(0.08, 0.1);
        for (let k = 0; k < flaps; k++) {
          const peak = rand(0.7, 1) * (1 - (0.65 * k) / flaps) * 2.2;
          amp.gain.setValueAtTime(0, tf);
          amp.gain.linearRampToValueAtTime(peak, tf + 0.012);
          amp.gain.linearRampToValueAtTime(0, tf + 0.05);
          tf += gap * rand(0.9, 1.1);
          gap *= 0.96;
        }
        noiseSource(ctx, t, tf + 0.1).connect(filterNode(ctx, 'bandpass', rand(700, 1300) * p, 0.9)).connect(amp).connect(out);
      }
    },
  },
  /** A cat: a gliding buzz through two moving formants. */
  meow: {
    level: 0.3, dur: 0.85,
    make(ctx, out, t, p) {
      const dur = rand(0.5, 0.7);
      const b = rand(470, 560) * p;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(b, t);
      osc.frequency.linearRampToValueAtTime(b * 1.45, t + dur * 0.28);
      osc.frequency.linearRampToValueAtTime(b * 0.85, t + dur);
      const f1 = filterNode(ctx, 'bandpass', 800, 4);
      f1.frequency.setValueAtTime(800, t);
      f1.frequency.linearRampToValueAtTime(1150, t + dur * 0.35);
      f1.frequency.linearRampToValueAtTime(600, t + dur);
      const f2 = filterNode(ctx, 'bandpass', 2500, 6);
      f2.frequency.setValueAtTime(2500, t);
      f2.frequency.linearRampToValueAtTime(1400, t + dur);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(1.6, t + dur * 0.15);
      amp.gain.linearRampToValueAtTime(1.1, t + dur * 0.6);
      amp.gain.linearRampToValueAtTime(0, t + dur);
      osc.connect(f1).connect(amp);
      osc.connect(f2).connect(amp);
      amp.connect(out);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },
  },
  /** The keep bell: hum, prime, tierce, quint, nominal ... with long, unequal decays. */
  bell: {
    level: 0.3, dur: 9,
    make(ctx, out, t, p) {
      ring(ctx, out, t, 294 * p, [
        [0.5, 0.35, 1.25], [1, 0.5, 1.0], [1.2, 0.3, 0.75], [1.5, 0.16, 0.6],
        [2, 0.3, 0.5], [2.67, 0.12, 0.32], [3.01, 0.1, 0.25], [4.1, 0.06, 0.15],
      ]);
      burst(ctx, out, t, { type: 'bandpass', f: 1800, q: 0.8, d: 0.012, g: 0.8 });
    },
  },
  /** Soft footstep on cobbles for walk-about mode. */
  footstep: {
    level: 0.24, dur: 0.35,
    make(ctx, out, t, p) {
      burst(ctx, out, t, { f: rand(500, 800) * p, a: 0.004, d: 0.035, g: 2.2 });
      tone(ctx, out, t, { f: 95 * p, a: 0.003, d: 0.03, g: 0.5 });
      burst(ctx, out, t + 0.03, { type: 'bandpass', f: 2600, q: 1, a: 0.01, d: 0.03, g: 0.2 });
    },
  },
  /** Something dropping into the canal: slap, spray, a few plips. */
  splash: {
    level: 0.42, dur: 1.1,
    make(ctx, out, t, p) {
      burst(ctx, out, t, { type: 'bandpass', f: 1300 * p, f2: 450 * p, glide: 0.2, q: 0.9, a: 0.004, d: 0.14, g: 2.4 });
      burst(ctx, out, t + 0.02, { type: 'highpass', f: 3000, a: 0.03, d: 0.18, g: 0.35 });
      tone(ctx, out, t, { f: 140 * p, f2: 70 * p, glide: 0.1, a: 0.003, d: 0.07, g: 0.6 });
      const plips = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < plips; i++) {
        const f = rand(550, 1300) * p;
        tone(ctx, out, t + rand(0.12, 0.6), { f, f2: f * 1.7, glide: 0.05, a: 0.004, d: 0.018, g: rand(0.1, 0.25) });
      }
    },
  },
  /** Extra (not in the required list): a little run of chirps, also used by the daytime ambience. */
  bird: {
    level: 0.1, dur: 1,
    make(ctx, out, t, p) {
      const chirps = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < chirps; k++) {
        const tk = t + k * rand(0.15, 0.22);
        const osc = ctx.createOscillator();
        const f = (3200 + k * 150) * p;
        osc.frequency.setValueAtTime(f, tk);
        osc.frequency.linearRampToValueAtTime(f + 1400, tk + 0.04);
        osc.frequency.linearRampToValueAtTime(f - 500, tk + 0.12);
        const amp = ctx.createGain();
        amp.gain.setValueAtTime(0, tk);
        amp.gain.setValueCurveAtTime(HANN, tk, 0.12);
        osc.connect(amp).connect(out);
        osc.start(tk);
        osc.stop(tk + 0.14);
      }
    },
  },
};

/** Names accepted by `play`. */
export const ONE_SHOT_NAMES = Object.keys(RECIPES);
/** Names accepted by `setBed`. */
export const BED_NAMES = ['crowd', 'water', 'wind', 'forge', 'inn'];

/* ------------------------------------------------------------------------------------------
 * 3. bed bakers: plain Float32Array maths, run once at start-up
 *    Slow modulations use whole numbers of cycles per loop, so loops close without a seam.
 * ---------------------------------------------------------------------------------------- */

/** Cross-fade the tail into the head (equal power) and drop the tail. */
function closeLoop(data, rate) {
  const x = Math.floor(rate * LOOP_FADE);
  const n = data.length - x;
  for (let i = 0; i < x; i++) {
    const u = (i / x) * Math.PI * 0.5;
    data[i] = data[i] * Math.sin(u) + data[n + i] * Math.cos(u);
  }
  return data.subarray(0, n);
}

/** Scale to a target loudness, never letting the peak pass 0.9. */
function normalise(data, rms) {
  let sum = 0, peak = 1e-4;
  for (let i = 0; i < data.length; i++) { sum += data[i] * data[i]; peak = Math.max(peak, Math.abs(data[i])); }
  const g = Math.min(rms / Math.sqrt(sum / data.length + 1e-9), 0.9 / peak);
  for (let i = 0; i < data.length; i++) data[i] *= g;
  return data;
}

/**
 * Many people talking at once. Each voice is a buzz + breath through two wandering formant
 * band-passes, gated by syllables and by phrases with pauses. Summed, it is a murmur without words.
 */
function bakeVoices(seconds, count, pauseScale, soften) {
  const sr = BED_RATE, n = Math.floor(sr * seconds), out = new Float32Array(n);
  const damp = 0.2;
  for (let v = 0; v < count; v++) {
    const basePitch = rand(95, 235), level = rand(0.35, 1);
    let pitch = basePitch, pitchTo = basePitch, phase = Math.random();
    let f1 = 500, f2 = 1500, f1To = 500, f2To = 1500;
    let lo1 = 0, bp1 = 0, lo2 = 0, bp2 = 0, amp = 0;
    let speaking = Math.random() < 0.7, left = rand(0.2, 2) * sr;
    let syl = Math.random(), sylRate = rand(3, 5.5);
    for (let i = 0; i < n; i++) {
      if (--left <= 0) {
        speaking = !speaking;
        left = sr * (speaking ? rand(0.8, 3.2) : rand(0.25, 1.6) * pauseScale);
      }
      syl += sylRate / sr;
      if (syl >= 1) {
        syl -= 1; sylRate = rand(3, 5.8);
        f1To = rand(280, 820); f2To = rand(900, 2300); pitchTo = basePitch * rand(0.88, 1.15);
      }
      f1 += (f1To - f1) * 0.0015; f2 += (f2To - f2) * 0.0015; pitch += (pitchTo - pitch) * 0.0005;
      const s = Math.sin(Math.PI * syl);
      amp += ((speaking ? s * s : 0) - amp) * 0.004;
      phase += pitch / sr; if (phase >= 1) phase -= 1;
      const x = (2 * phase - 1) * 0.45 + white() * 0.55;
      const k1 = (TAU * f1) / sr, k2 = (TAU * f2) / sr;
      lo1 += k1 * bp1; bp1 += k1 * (x - lo1 - damp * bp1);
      lo2 += k2 * bp2; bp2 += k2 * (x - lo2 - damp * bp2);
      out[i] += (bp1 + bp2 * 0.6) * amp * level;
    }
  }
  let lp = 0;                                   // distance: roll the top off
  for (let i = 0; i < n; i++) { lp += (out[i] - lp) * soften; out[i] = lp; }
  return normalise(closeLoop(out, sr), 0.14);
}

/** Wind: a low body plus a faint whistling band, both gusting. */
function bakeWind(seconds) {
  const sr = BED_RATE, n = Math.floor(sr * seconds), out = new Float32Array(n);
  const w = TAU / (seconds - LOOP_FADE);
  let a = 0, b = 0, lo = 0, bp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, x = white();
    a += (x - a) * 0.04; b += (a - b) * 0.008;
    const gust = 0.55 + 0.3 * Math.sin(w * t) + 0.15 * Math.sin(w * 3 * t + 2);
    const k = (TAU * (520 + 260 * Math.sin(w * 2 * t + 1) + 120 * Math.sin(w * 5 * t))) / sr;
    lo += k * bp; bp += k * (x - lo - 0.25 * bp);
    out[i] = (a - b) * 3 * gust + bp * 0.07 * gust * gust;
  }
  return normalise(closeLoop(out, sr), 0.14);
}

/** Canal water: lapping band noise, a little sparkle, and the odd plip. */
function bakeWater(seconds) {
  const sr = BED_RATE, n = Math.floor(sr * seconds), out = new Float32Array(n);
  const w = TAU / (seconds - LOOP_FADE);
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, x = white();
    a += (x - a) * 0.3; b += (a - b) * 0.06;
    const lap = 0.5 + 0.5 * Math.sin(w * 7 * t) * Math.sin(w * 3 * t);
    const sparkle = 0.5 + 0.5 * Math.sin(w * 11 * t + 1);
    out[i] = (a - b) * lap + (x - a) * 0.1 * sparkle * sparkle * lap;
  }
  const plips = Math.round(seconds * 1.3);
  for (let p = 0; p < plips; p++) {
    const start = Math.floor(rand(0.02, 0.95) * n), len = Math.floor(sr * rand(0.03, 0.06));
    const f0 = rand(600, 1500), g = rand(0.12, 0.3);
    let ph = 0;
    for (let i = 0; i < len && start + i < n; i++) {
      const u = i / len;
      ph += (TAU * f0 * (1 + 0.7 * u)) / sr;
      out[start + i] += Math.sin(ph) * Math.sin(Math.PI * u) ** 2 * g;
    }
  }
  return normalise(closeLoop(out, sr), 0.12);
}

/** Forge fire: a soft breathing roar with crackles (Unity "fire"). */
function bakeFire(seconds) {
  const sr = BED_RATE, n = Math.floor(sr * seconds), out = new Float32Array(n);
  const w = TAU / (seconds - LOOP_FADE);
  let a = 0, crack = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    a += (white() - a) * 0.1;
    if (Math.random() < 0.0006) crack = rand(0.4, 1);
    crack *= 0.992;
    const flutter = 0.75 + 0.25 * Math.sin(w * 9 * t) * Math.sin(w * 4 * t + 1);
    const breath = 0.8 + 0.2 * Math.sin(w * 2 * t);
    out[i] = a * 1.2 * flutter * breath + white() * crack * 0.3;
  }
  return normalise(closeLoop(out, sr), 0.13);
}

/** Evening crickets (Unity "crickets"); exactly periodic over 4 s, so no cross-fade is needed. */
function bakeCrickets() {
  const sr = BED_RATE, n = sr * 4, out = new Float32Array(n);
  const frac = (v) => v - Math.floor(v);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const pulse = frac(t * 4) < 0.45 ? Math.abs(Math.sin(TAU * 38 * t)) : 0;
    const other = frac(t * 2.5 + 0.3) < 0.3 ? 0.55 * Math.abs(Math.sin(TAU * 31 * t)) : 0;
    out[i] = Math.sin(TAU * 4300 * t) * pulse * 0.22 + Math.sin(TAU * 3850 * t) * other * 0.22;
  }
  return normalise(out, 0.1);
}

/** Every baked loop, in the order they are built. name -> () => Float32Array */
const BAKERS = [
  ['wind', () => bakeWind(12.5)],
  ['crowdDense', () => bakeVoices(8.5, 14, 0.6, 0.45)],
  ['crowdSparse', () => bakeVoices(10.3, 5, 1.6, 0.4)],
  ['water', () => bakeWater(9.5)],
  ['forge', () => bakeFire(6.5)],
  ['inn', () => bakeVoices(7.1, 3, 1.2, 0.7)],
  ['crickets', bakeCrickets],
];

/* ------------------------------------------------------------------------------------------
 * 4. the engine: one per AudioContext (live or offline)
 * ---------------------------------------------------------------------------------------- */

/** Soft clipper: straight below 0.6, bending over to stay under 0.9. Guarantees no hard clipping. */
function softClipCurve() {
  const n = 2049, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, ax = Math.abs(x);
    curve[i] = Math.sign(x) * (ax < 0.6 ? ax : 0.6 + 0.38 * Math.tanh((ax - 0.6) / 0.38));
  }
  return curve;
}

/**
 * @param {BaseAudioContext} ctx
 * @param {{offline?: boolean, nearHeight?: number, farHeight?: number}} opt
 */
function buildEngine(ctx, opt = {}) {
  const offline = !!opt.offline;
  const nearH = opt.nearHeight ?? 25, farH = opt.farHeight ?? 260;

  // master chain: buses -> gain -> high shelf -> compressor -> soft clip -> out
  const master = ctx.createGain();
  master.gain.value = MASTER_LEVEL;
  const shelf = filterNode(ctx, 'highshelf', 5500, 0.7);
  shelf.gain.value = -5;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3.5;
  comp.attack.value = 0.004; comp.release.value = 0.22;
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve();
  master.connect(shelf).connect(comp).connect(clip).connect(ctx.destination);
  const bedBus = ctx.createGain(), shotBus = ctx.createGain();
  bedBus.connect(master); shotBus.connect(master);
  const canPan = typeof ctx.createStereoPanner === 'function';

  const state = { muted: false, dusk: 0 };
  const ears = { x: 0, z: 0, h: nearH, yaw: 0 };       // smoothed
  const earsTo = { x: 0, z: 0, h: nearH, yaw: 0, set: false };
  let far = 0;                                          // 0 camera close .. 1 whole-town view

  /** Distance falloff and stereo position of a ground point; refNear/refFar = half-level distance. */
  function locate(x, z, refNear, refFar) {
    const dx = x - ears.x, dz = z - ears.z;
    const d = Math.hypot(dx, dz) / lerp(refNear, refFar, far);
    const right = dx * Math.cos(ears.yaw) - dz * Math.sin(ears.yaw);
    return { att: 1 / (1 + d * d), pan: clamp(right / lerp(14, 160, far), -1, 1) * 0.85 };
  }

  /* ---- ambient beds ---- */

  // base = overall level; ref = [near, far] half-level distance (null: heard everywhere)
  const beds = {
    crowd: { base: 0.38, ref: [34, 150], x: 0, z: 0, level: 1 },
    wind: { base: 0.3, ref: null, x: 0, z: 0, level: 1 },
    water: { base: 0.42, ref: [18, 110], x: 0, z: 0, level: 0 },
    forge: { base: 0.4, ref: [10, 90], x: 0, z: 0, level: 0 },
    inn: { base: 0.36, ref: [11, 90], x: 0, z: 0, level: 0 },
    crickets: { base: 0.07, ref: null, x: 0, z: 0, level: 1 },
  };
  const live = {};          // name -> { gain, pan } once its buffer is baked
  const tone_ = {};         // extra per-bed nodes driven by dusk
  const set = (param, v, tau) => {
    if (offline) param.value = v; else param.setTargetAtTime(v, ctx.currentTime, tau);
  };

  function loop(data) {
    const buf = ctx.createBuffer(1, data.length, BED_RATE);
    buf.getChannelData(0).set(data);
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.start(0, Math.random() * buf.duration * 0.9);
    return src;
  }

  /** Wire one baked loop into its bed. Beds fade in from silence when they arrive. */
  function addLoop(name, data) {
    const src = loop(data);
    const bedName = name.startsWith('crowd') ? 'crowd' : name;
    let bed = live[bedName];
    if (!bed) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      bed = live[bedName] = { gain, pan: null, last: -1, lastPan: 9 };
      if (beds[bedName].ref && canPan) {
        bed.pan = ctx.createStereoPanner();
        gain.connect(bed.pan).connect(bedBus);
      } else gain.connect(bedBus);
    }
    if (bedName === 'crowd') {
      // dense and sparse murmurs cross-fade with dusk, then share one low-pass
      if (!tone_.crowdLp) { tone_.crowdLp = filterNode(ctx, 'lowpass', 3400, 0.5); tone_.crowdLp.connect(bed.gain); }
      const mix = ctx.createGain();
      mix.gain.value = 0;
      tone_[name] = mix;
      src.connect(mix).connect(tone_.crowdLp);
    } else if (bedName === 'wind') {
      tone_.windLp = filterNode(ctx, 'lowpass', 900, 0.5);
      src.connect(tone_.windLp).connect(bed.gain);
    } else src.connect(bed.gain);
    refreshBeds(true);
  }

  function bedTarget(name) {
    const b = beds[name], k = state.dusk;
    let g = b.base * b.level, pan = 0;
    if (b.ref) { const s = locate(b.x, b.z, b.ref[0], b.ref[1]); g *= s.att; pan = s.pan * 0.7; }
    if (name === 'crowd') g *= lerp(1, 0.55, far) * (1 - 0.3 * k);
    else if (name === 'wind') g *= lerp(0.7, 1.5, far) * (1 + 0.4 * k);
    else if (name === 'crickets') g *= k * lerp(1, 0.8, far);
    else if (name === 'inn') g *= lerp(1, 0.5, far) * (1 + 0.3 * k);
    else g *= lerp(1, 0.55, far);
    return { g, pan };
  }

  function refreshBeds(force) {
    const k = state.dusk;
    for (const name in live) {
      const bed = live[name], { g, pan } = bedTarget(name);
      if (force || Math.abs(g - bed.last) > 0.002) { set(bed.gain.gain, g, 0.3); bed.last = g; }
      if (bed.pan && (force || Math.abs(pan - bed.lastPan) > 0.01)) { set(bed.pan.pan, pan, 0.3); bed.lastPan = pan; }
    }
    if (force || k !== refreshBeds.dusk) {
      refreshBeds.dusk = k;
      if (tone_.crowdDense) set(tone_.crowdDense.gain, 1 - 0.8 * k, 0.5);
      if (tone_.crowdSparse) set(tone_.crowdSparse.gain, 0.35 + 0.35 * k, 0.5);
      if (tone_.crowdLp) set(tone_.crowdLp.frequency, lerp(3400, 2300, k), 0.5);
      if (tone_.windLp) set(tone_.windLp.frequency, lerp(900, 1400, k), 0.5);
    }
  }

  // Baking takes a moment, so live contexts do one loop per timer tick; offline bakes what it is asked for.
  if (offline) {
    for (const [name, bake] of BAKERS) if (!opt.only || opt.only.includes(name)) addLoop(name, bake());
  } else {
    let next = 0;
    const step = () => {
      if (next >= BAKERS.length || ctx.state === 'closed') return;
      const [name, bake] = BAKERS[next++];
      addLoop(name, bake());
      setTimeout(step, 30);
    };
    setTimeout(step, 0);
  }

  /* ---- one-shot voices ---- */

  const voices = [];        // { input, tail, end, level, born }
  const dying = [];         // dropped voices fading out, waiting to be disconnected

  function prune(now) {
    for (const list of [voices, dying]) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].end <= now) { list[i].tail.disconnect(); list.splice(i, 1); }
      }
    }
  }

  /** Make room for a sound of this level. False if it would itself be the quietest. */
  function makeRoom(level, now) {
    if (voices.length < MAX_VOICES) return true;
    let worst = null, worstScore = Infinity;
    for (const v of voices) {
      const age = clamp((now - v.born) / (v.end - v.born), 0, 1);
      const score = v.level * (1 - 0.7 * age);         // quiet and nearly finished go first
      if (score < worstScore) { worstScore = score; worst = v; }
    }
    if (worstScore > level) return false;
    worst.input.gain.cancelScheduledValues(now);
    worst.input.gain.setTargetAtTime(0, now, 0.012);
    worst.end = now + 0.08;
    voices.splice(voices.indexOf(worst), 1);
    dying.push(worst);
    return true;
  }

  function play(name, o = {}) {
    const recipe = RECIPES[name];
    if (!recipe || state.muted || (!offline && ctx.state !== 'running')) return;
    const now = ctx.currentTime;
    prune(now);
    const placed = o.x != null && o.z != null;
    const spot = placed ? locate(o.x, o.z, 16, 110) : { att: 1, pan: 0 };
    const level = (o.gain ?? 1) * recipe.level * spot.att * lerp(1, 0.45, far);
    if (!(level > 0.003) || !makeRoom(level, now)) return;

    const input = ctx.createGain();
    input.gain.value = level;
    let tail = input;
    if (canPan) { tail = ctx.createStereoPanner(); tail.pan.value = spot.pan; input.connect(tail); }
    tail.connect(shotBus);
    const t = now + 0.004 + Math.random() * 0.012;       // never exactly on the frame
    const pitch = clamp(o.pitch ?? 1, 0.25, 4) * rand(0.96, 1.04);
    recipe.make(ctx, input, t, pitch);
    voices.push({ input, tail, level, born: now, end: t + recipe.dur });
  }

  /* ---- per-frame ---- */

  let lastTime = ctx.currentTime, sinceBeds = 1;
  let birdIn = rand(2, 5), laughIn = rand(8, 16);

  function update(dt) {
    const now = ctx.currentTime;
    const real = clamp(now - lastTime, 0, 0.25);         // audio-clock time: keeps working while the sim is paused
    lastTime = now;
    const k = 1 - Math.exp(-real * 7);
    ears.x += (earsTo.x - ears.x) * k; ears.z += (earsTo.z - ears.z) * k;
    ears.h += (earsTo.h - ears.h) * k; ears.yaw = earsTo.yaw;
    far = clamp((ears.h - nearH) / (farH - nearH), 0, 1);
    sinceBeds += real;
    if (sinceBeds > 0.08) { sinceBeds = 0; refreshBeds(false); prune(now); }

    if (!(dt > 0)) return;                               // paused: no new incidental sounds
    birdIn -= dt;
    if (birdIn < 0) {
      birdIn = rand(1.5, 7.5);
      if (state.dusk < 0.5) play('bird', { x: ears.x + rand(-20, 20), z: ears.z + rand(-20, 20), gain: 0.8, pitch: rand(0.85, 1.25) });
    }
    laughIn -= dt;
    if (laughIn < 0) {
      laughIn = rand(9, 22);
      const inn = beds.inn;
      if (inn.level > 0 && live.inn && live.inn.last > 0.03) play('laugh', { x: inn.x, z: inn.z, gain: 0.3 * inn.level, pitch: rand(0.9, 1.1) });
    }
  }

  return {
    ctx, play, update,
    setMuted(m) {
      state.muted = !!m;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(m ? 0 : MASTER_LEVEL, ctx.currentTime, 0.04);
    },
    setDusk(k) { state.dusk = clamp(+k || 0, 0, 1); if (offline) refreshBeds(true); },
    setListener(x, z, height, yaw) {
      earsTo.x = +x || 0; earsTo.z = +z || 0;
      if (height != null) earsTo.h = +height || 0;
      if (yaw != null) earsTo.yaw = +yaw || 0;
      if (!earsTo.set || offline) {                      // first call snaps, later ones glide
        earsTo.set = true;
        ears.x = earsTo.x; ears.z = earsTo.z; ears.h = earsTo.h; ears.yaw = earsTo.yaw;
        far = clamp((ears.h - nearH) / (farH - nearH), 0, 1);
        if (offline) refreshBeds(true);
      }
    },
    setBed(name, x, z, level) {
      const b = beds[name];
      if (!b) return;
      if (x != null) b.x = +x || 0;
      if (z != null) b.z = +z || 0;
      if (level != null) b.level = clamp(+level || 0, 0, 4);
      if (offline) refreshBeds(true);
    },
    get voiceCount() { return voices.length; },
    get bedsReady() { return Object.keys(live).length; },
  };
}

/* ------------------------------------------------------------------------------------------
 * 5. public API
 * ---------------------------------------------------------------------------------------- */

/**
 * Create the town's sound system. Nothing is allocated until `start()`; before that (or where
 * the Web Audio API is missing) every method is a harmless no-op.
 *
 * @param {object} [options]
 * @param {number} [options.nearHeight=25]  camera height/distance (m) of the closest view
 * @param {number} [options.farHeight=260]  camera height/distance (m) of the whole-town view
 * @returns {{
 *   start(): void, readonly started: boolean,
 *   setMuted(muted: boolean): void, readonly muted: boolean,
 *   setDusk(k: number): void,
 *   setListener(x: number, z: number, height: number, yaw?: number): void,
 *   setBed(name: 'crowd'|'water'|'wind'|'forge'|'inn', x: number, z: number, level: number): void,
 *   play(name: string, opts?: {x?: number, z?: number, gain?: number, pitch?: number}): void,
 *   update(dt: number): void
 * }}
 */
export function createSound(options = {}) {
  let engine = null, failed = false, muted = false;
  const pending = [];                                    // settings made before start() are replayed
  const call = (method, args) => {
    if (engine) { try { engine[method](...args); } catch { /* audio must never break the app */ } }
    else if (method !== 'play' && method !== 'update') pending.push([method, args]);
  };

  return {
    /**
     * Call from the first click or key press. Creates (or resumes) the AudioContext and starts
     * the ambient beds, which fade in over the next second as they are synthesised. Safe to repeat.
     */
    start() {
      if (failed) return;
      try {
        if (!engine) {
          const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
          if (!AC) { failed = true; return; }
          engine = buildEngine(new AC({ latencyHint: 'interactive' }), options);
          for (const [method, args] of pending.splice(0)) call(method, args);
        }
        const { ctx } = engine;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      } catch { failed = true; engine = null; }
    },
    /** True once `start()` has built the audio graph. */
    get started() { return !!engine; },

    /** Master mute, with a short fade so it never clicks. */
    setMuted(m) { muted = !!m; call('setMuted', [muted]); },
    /** Current mute state. */
    get muted() { return muted; },

    /** 0 afternoon .. 1 dusk: thinner, lower crowd; a little more wind; faint crickets; no birdsong. */
    setDusk(k) { call('setDusk', [k]); },

    /**
     * Where the camera looks at on the ground (metres) and how high/far it is. Sounds are
     * attenuated and panned around this point; the higher the camera, the wider and quieter.
     * `yaw` (optional, radians, three.js `rotation.y` of the camera rig) keeps left/right
     * correct after Q/E rotation: screen-right is (cos yaw, -sin yaw) in (x, z).
     */
    setListener(x, z, height, yaw) { call('setListener', [x, z, height, yaw]); },

    /**
     * Place an ambient bed and set its level (0 silences it, 1 is nominal).
     * 'crowd' and 'wind' default to level 1 (crowd at the origin); 'water', 'forge' and 'inn'
     * are silent until placed. 'wind' ignores the position.
     */
    setBed(name, x, z, level) { call('setBed', [name, x, z, level]); },

    /**
     * Play a one-shot on the ground plane; omit x/z for an unpositioned sound.
     * Names: see ONE_SHOT_NAMES. Unknown names and calls before `start()` do nothing.
     */
    play(name, opts) { call('play', [name, opts || {}]); },

    /** Call every frame with the simulation's dt (0 while paused). */
    update(dt) { call('update', [dt]); },

    /** Diagnostics for tests: live one-shot voices and how many beds have been baked. */
    get debug() { return engine ? { voices: engine.voiceCount, beds: engine.bedsReady, state: engine.ctx.state } : null; },
  };
}

/**
 * Test helper: render one one-shot or one bed through the full master chain, offline.
 * @param {string} name  a one-shot name, a bed name, or 'crickets'
 * @param {{seconds?: number, sampleRate?: number, dusk?: number, count?: number}} [opt]
 *        count: play the one-shot this many times at once (polyphony / clipping check)
 * @returns {Promise<AudioBuffer>}
 */
export function renderOffline(name, opt = {}) {
  const rate = opt.sampleRate || 44100;
  const isShot = !!RECIPES[name];
  const seconds = opt.seconds || (isShot ? RECIPES[name].dur + 0.2 : 4);
  const ctx = new OfflineAudioContext(2, Math.ceil(rate * seconds), rate);
  const only = isShot ? [] : name === 'crowd' ? ['crowdDense', 'crowdSparse'] : [name];
  const engine = buildEngine(ctx, { offline: true, only });
  engine.setListener(0, 0, 25, 0);
  engine.setDusk(opt.dusk ?? (name === 'crickets' ? 1 : 0));
  if (isShot) for (let i = 0; i < (opt.count || 1); i++) engine.play(name, { x: 0, z: 0 });
  else engine.setBed(name, 0, 0, 1);
  return ctx.startRendering();
}
