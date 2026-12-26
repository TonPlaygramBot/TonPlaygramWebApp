/** Deterministic, synthesized table-tennis foley: a hollow ball and a wooden
 * table ring very briefly; the rubber paddle sound is softer and lower.
 * Buffers are generated once on demand, without network requests. */
const TYPES = ['hit', 'bounce', 'serve', 'net', 'point', 'win', 'swish'] as const;
type Sound = typeof TYPES[number];
const clamp = (v: number, low: number, high: number) =>
  Math.max(low, Math.min(high, Number.isFinite(v) ? v : 0));

export function synthesizeTableTennisFoley(type: Sound, hz: number): Float32Array {
  const durations = {hit:.065, bounce:.045, serve:.065, net:.13, point:.48, win:.78, swish:.16};
  const out = new Float32Array(Math.ceil(hz * durations[type]));
  let seed = 913 + TYPES.indexOf(type) * 71, previous = 0, low = 0;
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296)*2-1;
  for (let i = 0; i < out.length; i++) {
    const t = i / hz;
    const w = random(), high = w - previous;
    previous = w; low = .84 * low + .16 * w;
    const ring = (f: number, decay: number) => Math.sin(2 * Math.PI * f * t) * Math.exp(-t / decay);
    const attack = Math.min(1, t * 17000);
    const tail = Math.min(1, (out.length-i)/(hz*.004));
    let v = 0;
    if (type === 'hit' || type === 'serve')
      v = .43*ring(630,.009) + .20*ring(1340,.006) + .16*ring(2620,.003) + .18*high*Math.exp(-t/.0025);
    else if (type === 'bounce')
      v = .38*ring(1020,.012) + .30*ring(2170,.006) + .13*ring(4820,.004) + .09*high*Math.exp(-t/.002);
    else if (type === 'net')
      v = .35*low*Math.exp(-t/.034) + .12*ring(176,.026) + .22*high*Math.exp(-t/.022);
    else if (type === 'swish')
      v = .38*(w-low)*Math.pow(Math.sin(Math.PI*t/durations[type]),2)*Math.exp(-t/.3);
    else {
      const freqs = type === 'win' ? [523,659,784,1046] : [523,659];
      freqs.forEach((f,j) => {
        const at = t-j*.12;
        if (at >= 0) v += .24*Math.sin(2*Math.PI*f*at)*Math.min(1,at*180)*Math.exp(-at/.065);
      });
    }
    out[i] = clamp(v*attack*tail,-1,1);
  }
  return out;
}

export class TableTennisAudio {
  ctx: AudioContext | null = null;
  private audible = true;
  private output: GainNode | null = null;
  private buffers = new Map<Sound,AudioBuffer>();
  private active = new Set<AudioBufferSourceNode>();

  get enabled() { return this.audible; }
  set enabled(value: boolean) {
    this.audible = value;
    if(this.output && this.ctx) this.output.gain.setTargetAtTime(value ? 0.75 : 0, this.ctx.currentTime, .008);
  }
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      this.ctx = new C();
      this.output = this.ctx.createGain();
      this.output.gain.value = this.enabled ? .75 : 0;
      this.output.connect(this.ctx.destination);
    }
    void this.ctx?.resume().catch(() => {});
  }
  play(type: string, intensity = .5, pan = 0) {
    const c = this.ctx;
    if(!c || !this.output || !this.enabled || c.state !== 'running' ||
       !TYPES.includes(type as Sound)) return;
    const sound = type as Sound;
    let buffer = this.buffers.get(sound);
    if(!buffer){
      const samples = synthesizeTableTennisFoley(sound,c.sampleRate);
      buffer = c.createBuffer(1,samples.length,c.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.buffers.set(sound,buffer);
    }
    const power = clamp(intensity,.1,1);
    const source = c.createBufferSource(), volume = c.createGain();
    source.buffer = buffer;
    source.playbackRate.value = sound === 'point' || sound === 'win' ? 1 : .93 + power*.15;
    volume.gain.value = (sound === 'swish' ? .10 : sound === 'hit' || sound === 'serve' ? .27 : .19) * (.45+.55*power);
    source.connect(volume);
    const stereo = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null;
    if(stereo) { stereo.pan.value = clamp(pan,-.8,.8); volume.connect(stereo).connect(this.output); }
    else volume.connect(this.output);
    this.active.add(source);
    source.onended = () => {
      this.active.delete(source); source.disconnect(); volume.disconnect(); stereo?.disconnect();
    };
    source.start();
  }
  dispose() {
    for (const source of this.active) { try { source.stop(); } catch {} }
    this.active.clear();
    void this.ctx?.close().catch(() => {});
    this.output?.disconnect();
    this.output = null;
    this.ctx = null;
    this.buffers.clear();
  }
}
