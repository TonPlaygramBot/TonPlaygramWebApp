import { assets } from './assets';
import { decode } from './render';
import { clamp, side, type Event, type Seat, type Surface, type MatchState } from './engine';

export function courtMix(seat: Seat, point: { x: number; z: number }) {
  const sign = side(seat);
  return {
    pan: clamp(point.x * sign * .13, -.76, .76),
    gain: .64 + .36 * clamp((point.z * sign + 12) / 24, 0, 1)
  };
}

/** Layer short, irregular handclaps over a diffuse stereo crowd. The buffer
 * is synthesized once per audio context and reused for points and victories. */
function applause(context: AudioContext) {
  const hz = context.sampleRate;
  const out = context.createBuffer(2, Math.floor(1.32 * hz), hz);
  let seed = 761;
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let channel = 0; channel < 2; channel++) {
    const data = out.getChannelData(channel);
    let bed = 0;
    for (let n = 0; n < data.length; n++) {
      const t = n / data.length;
      bed = .95 * bed + .05 * (2 * noise() - 1);
      data[n] = bed * .24 * Math.min(1, t * 9) * (1 - t);
    }
    for (let i = 0; i < 148; i++) {
      const offset = Math.floor((.04 + Math.pow(noise(), 1.7)) * hz);
      const power = (.025 + noise() * .046) * (1 - offset / data.length);
      const length = Math.floor((.028 + noise() * .043) * hz);
      let tail = 0;
      for (let n = 0; n < length; n++) {
        const sample = noise() * 2 - 1;
        tail = tail * .83 + sample * .17;
        const decay = 1 - n / length;
        data[offset + n] += (sample - tail) * power * decay * decay;
      }
    }
  }
  return out;
}

export class TennisAudio {
  ctx: AudioContext | null = null;
  gain: GainNode | null = null;
  buffers: Record<string, AudioBuffer> = {};
  private audible = true;
  private decoding: Promise<void> | null = null;
  seat: Seat = 0;
  lastEvent = 0;
  get enabled() {
    return this.audible;
  }
  set enabled(value: boolean) {
    this.audible = value;
    if (this.ctx && this.gain)
      this.gain.gain.setTargetAtTime(
        value ? 0.5 : 0,
        this.ctx.currentTime,
        0.015
      );
  }
  async unlock() {
    if (!this.ctx) {
      const C =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.enabled ? 0.5 : 0;
      this.gain.connect(this.ctx.destination);
      const context = this.ctx;
      this.decoding = Promise.all(
        (['hit', 'bounce', 'step'] as const).map(async (name) => {
          try {
            const buffer = await context.decodeAudioData(
              decode(assets[name]).buffer
            );
            if (this.ctx === context) this.buffers[name] = buffer;
          } catch {}
        })
      ).then(() => {});
    }
    // Resume inside the input gesture, before awaiting sample decoding (iOS).
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') await this.ctx.resume();
    await this.decoding;
  }
  tone(freq: number, duration: number, at = 0, volume = 0.08) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.gain || !this.enabled) return;
    const c = this.ctx,
      o = c.createOscillator(),
      g = c.createGain(),
      t = c.currentTime + at;
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g);
    g.connect(this.gain);
    o.start(t);
    o.stop(t + duration);
  }
  sample(name: string, rate = 1, point?: { x: number; z: number }) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.gain || !this.enabled) return;
    const b = this.buffers[name];
    if (!b) {
      this.tone(name === 'hit' ? 260 : 140, 0.07);
      return;
    }
    const node = this.ctx.createBufferSource();
    node.buffer = b;
    node.playbackRate.value = rate;
    if (point && typeof this.ctx.createStereoPanner === 'function') {
      const mix = courtMix(this.seat, point);
      const position = this.ctx.createStereoPanner();
      position.pan.value = mix.pan;
      const volume = this.ctx.createGain();
      volume.gain.value = mix.gain;
      node.connect(position).connect(volume).connect(this.gain);
    } else node.connect(this.gain);
    node.start();
  }
  crowd() {
    if (!this.ctx || this.ctx.state !== 'running' || !this.gain || !this.enabled) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.crowd ??= applause(this.ctx);
    src.connect(this.gain);
    src.start();
  }
  events(events: Event[], surface: Surface = 'hard', state?: MatchState) {
    for (const e of events) {
      if (e.id <= this.lastEvent) continue;
      this.lastEvent = e.id;
      if (e.type === 'hit' || e.type === 'serve') {
        const pitch = e.type === 'serve' ? 1.27 : e.label === 'slice' ? .86 :
          e.label === 'lob' ? .94 : e.label === 'topspin' ? 1.12 : 1;
        this.sample('hit', pitch, state?.players[e.seat]);
      }
      if (e.type === 'bounce')
        this.sample('bounce', surface === 'clay' ? 1.07 : surface === 'grass' ? .89 : 1.3, state?.ball);
      if (e.type === 'fault') this.tone(180, 0.12);
      if (e.type === 'point') {
        this.crowd();
        this.tone(e.seat === this.seat ? 660 : 330, 0.12);
      }
      if (e.type === 'win') {
        this.crowd();
        (e.seat === this.seat ? [523, 659, 784, 1046] : [392, 330, 262]).forEach((n, i) =>
          this.tone(n, 0.3, i * 0.14, 0.1)
        );
      }
    }
  }
  dispose() {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.gain = null;
    this.buffers = {};
  }
}
