// Original game audio synthesis. No recordings, external files or weapon-specific models.
const clips = Object.freeze({
  'step-paved': [.19, .105, 104, .48, 1400, .21],
  'step-wet': [.23, .13, 94, .44, 2600, .33],
  'step-soft': [.20, .12, 80, .34, 740, .09],
  land: [.32, .18, 68, .66, 1180, .14],
  door: [.30, .17, 125, .71, 2350, .22],
  punch: [.17, .09, 94, .61, 970, .10],
  kick: [.23, .13, 73, .68, 780, .08],
  block: [.15, .08, 136, .40, 1450, .14],
  'crash-light': [.38, .16, 132, .55, 3100, .28],
  'crash-heavy': [.64, .23, 61, .73, 3400, .37],
  'egg-splat': [.15, .08, 176, .31, 1860, .25],
  'tomato-splat': [.23, .13, 102, .53, 1250, .21]
});

export const FOLEY_SAMPLE_RATE = 24000;
export const FOLEY_VARIANTS = 3;
export const AMBIENCE_SAMPLE_RATE = 12000;
export const AMBIENCE_SECONDS = 4;

function randomGenerator(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return (x >>> 0) / 0xffffffff * 2 - 1;
  };
}
const alpha = (cutoff, rate) => 1 - Math.exp(-2 * Math.PI * cutoff / rate);
const pulse = (t, attack, tail) => t < 0 ? 0 :
  Math.min(1, t / attack) * Math.exp(-t / tail);
const hash = (str) => Array.from(str).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

// Small reusable mono takes. The UI uses two plucked notes with an airy
// transition. Shoes and cloth use a moving band of noise with short grains.
const accents = Object.freeze({
  'ui-open': .15, 'ui-sweep': .24, 'ui-ready': .23,
  'shoe-scuff': .16, 'shoe-splash': .215, 'cloth-lift': .26
});
function synthesizeAccent(key,v) {
  const rate = FOLEY_SAMPLE_RATE;
  const n = Math.round(rate * accents[key]);
  const samples = new Float32Array(n);
  const random = randomGenerator(hash(key) ^ Math.imul(v+1,0x85ebca6b));
  const ready = key==='ui-ready', chime = ready || key==='ui-open';
  const wet = key==='shoe-splash', scuff = key==='shoe-scuff';
  const f = (ready ? 660 : 440) * (1 + (v-1)*.007);
  const grainCount = wet ? 8 : scuff ? 13 : 0;
  let bright = 0, dark = 0;
  for(let i=0;i<n;i++) {
    const t = i/rate, x = i/(n-1);
    const sweep = Math.sin(Math.PI*x);
    const color = wet ? .72 : scuff ? .39 : .1+.32*sweep;
    bright += color * (random()-bright);
    dark += (scuff ? .055 : .13) * (bright-dark);
    const air = bright-dark;
    let sample;
    if (chime) {
      const note = Math.sin(2*Math.PI*f*t) * pulse(t,.003,.044);
      const high = Math.sin(3*Math.PI*f*t) * pulse(t-(ready ? .049 : .014),.004,.047);
      sample = .32*note + (ready ? .29 : .16)*high + .22*air*pulse(t,.002,.018);
    } else if (wet || scuff) {
      sample = air*(wet ? .69 : .47)*pulse(t,.009,.078);
    } else {
      const fold = .82+.18*Math.cos(2*Math.PI*(11+v)*t);
      sample = air*fold*sweep*sweep*(key==='cloth-lift' ? .86 : .66);
    }
    samples[i] = sample*Math.min(1,(n-i-1)/(.022*rate));
  }
  // Scatter little water drops or sole grains inside the same buffer so a
  // brisk run doesn't allocate a Web Audio voice for every speck of detail.
  for(let j=0;j<grainCount;j++) {
    const start = Math.floor(n*(.08+.55*(1+random())*.5));
    const hz = wet ? 950+random()*540 : 180+random()*70;
    const length = Math.round(rate*(wet ? .031 : .011));
    for(let i=0;i<length;i++) {
      const t=i/rate;
      const grain=wet ? Math.sin(2*Math.PI*hz*t*(1+9*t)) : random();
      samples[start+i] += grain*.065*Math.sin(Math.PI*i/length)**2;
    }
  }
  return samples;
}

export function streetFoleyKey(kind, severity) {
  if (kind === 'crash') return Number.isFinite(severity) && severity < 11 ? 'crash-light' : 'crash-heavy';
  if (kind === 'step') return 'step-paved';
  if (kind === 'melee-hit') return 'punch';
  return Object.hasOwn(clips, kind) ? kind : null;
}

export function streetStep(soundDistance, speed, dt, { grounded, onFoot, paved, rain } = {}) {
  if (![soundDistance, speed, dt].every(Number.isFinite) || !grounded || !onFoot || Math.abs(speed) <= .4) {
    return { next: 0, key: null, gain: 0 };
  }
  const pace = Math.min(9, Math.abs(speed));
  const stride = Math.min(2.15, .75 + .155 * pace);
  const distance = Math.max(0, soundDistance) + Math.min(.15, Math.max(0, dt)) * pace;
  if (distance < stride) return { next: distance, key: null, gain: 0 };
  return {
    next: Math.min(distance - stride, stride * .75),
    key: paved ? (rain >= .35 ? 'step-wet' : 'step-paved') : 'step-soft',
    gain: .42 + Math.min(.35, pace * .038)
  };
}

export function synthesizeFoley(key, variant = 0) {
  const v = Number.isInteger(variant) ? ((variant % FOLEY_VARIANTS) + FOLEY_VARIANTS) % FOLEY_VARIANTS : 0;
  if (Object.hasOwn(accents,key)) return synthesizeAccent(key,v);
  const profile = clips[key];
  if (!profile) return null;
  const [duration, decay, bodyHz, bodyGain, colorHz, texture] = profile;
  const random = randomGenerator(hash(key) ^ Math.imul(v + 1, 0x85ebca6b));
  const n = Math.ceil((duration + (v - 1) * .012) * FOLEY_SAMPLE_RATE);
  const samples = new Float32Array(n);
  const f = bodyHz * (1 + (v - 1) * .047);
  const bright = alpha(colorHz, FOLEY_SAMPLE_RATE), dark = alpha(260, FOLEY_SAMPLE_RATE);
  const hard = key.startsWith('crash') || key === 'door', soft = key === 'step-soft';
  const secondAt = hard ? .026 + .004 * v : .039 + .009 * v;
  let top = 0, low = 0, previous = 0;
  for (let i = 0; i < n; i++) {
    const t = i / FOLEY_SAMPLE_RATE, raw = random();
    top += bright * (raw - top);
    low += dark * (top - low);
    const grit = (top - low) * .8 + (raw - previous) * (hard ? .16 : .08);
    previous = raw;
    const body = Math.sin(2 * Math.PI * f * (t + .016 * (1 - Math.exp(-36 * t))))
      + .22 * Math.sin(2 * Math.PI * f * 2.55 * t + .34);
    const hit = (body * bodyGain * .48 + low * .56) * pulse(t, .004, decay * .44);
    const contact = (grit + (soft ? low * .7 : 0)) * (texture * .55 + .09) * (
      pulse(t, .003, decay * .52) + .78 * pulse(t - secondAt, .006, decay * .53));
    const after = hard ? (top * .46 + Math.sin(2 * Math.PI * (f * 4.1 + 85) * t) * .14)
      * texture * pulse(t - .072, .007, decay * .74) : 0;
    const release = Math.min(1, (n - 1 - i) / (FOLEY_SAMPLE_RATE * .037));
    samples[i] = (hit + contact + after) * release;
  }
  return samples;
}

/** Distinct low-cost loop grains; short crossfade makes the seam inaudible. */
export function synthesizeStreetBed(kind) {
  if (!['city', 'river', 'rolling'].includes(kind)) return null;
  const n = AMBIENCE_SAMPLE_RATE * AMBIENCE_SECONDS;
  const seam = Math.round(AMBIENCE_SAMPLE_RATE * .24);
  const buffer = new Float32Array(n + seam);
  const random = randomGenerator(hash(kind)), river = kind === 'river';
  const lowA = alpha(river ? 125 : 70, AMBIENCE_SAMPLE_RATE);
  const highA = alpha(river ? 1800 : kind === 'rolling' ? 780 : 580, AMBIENCE_SAMPLE_RATE);
  let low = 0, high = 0;
  for (let i = 0; i < buffer.length; i++) {
    const t = i / AMBIENCE_SAMPLE_RATE, r = random();
    low += lowA * (r - low);
    high += highA * (r - high);
    const breath = .78 + .14 * Math.sin(t * 4.1) + .08 * Math.sin(t * 11.37 + .8);
    buffer[i] = river ? (high - low * .79) * breath * 1.12
      : (low * 1.7 + high * (kind === 'rolling' ? .77 : .47)) * breath;
  }
  for (let i = 0; i < seam; i++) {
    const progress = i / seam;
    buffer[i] = buffer[n + i] * (1 - progress) + buffer[i] * progress;
  }
  return buffer.slice(0, n);
}
