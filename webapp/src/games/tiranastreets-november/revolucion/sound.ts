import type { ArtCue } from './artActions.mjs';

const phrases = {
  rally: [294, 392, 440],
  pickup: [880, 1175],
  objective: [440, 587, 740, 880],
  warning: [330, 330],
  hit: [135],
  win: [294, 440, 587, 740, 880, 1175],
  lose: [349, 294, 220, 147]
};
const novaScale = [327, 392, 490, 441];

type Cue = keyof typeof phrases | ArtCue | 'cheer' | 'encore'
  | 'clashBeat' | 'clashCall' | 'clashCounter' | 'clashBreak'
  | 'lineWarning' | 'disoriented' | 'marcherHeld' | 'surrender'
  | import('./neon.mjs').NeonCue | 'splash' | 'drain' | 'crackle' | 'brake' | 'carDoor' | 'passBy' | 'novaPulse';

type Surface = 'metal' | 'plastic';
type Position = { x: number; z: number };
type ArcadeCue = Position & {
  result: string; material: string; kind: string; variant?: string; group?: boolean;
  id?: number; author?: number; target?: number | null; time?: number;
};
const voiceLimit = 12;
const priority = (e: ArcadeCue) => e.author === -1 || e.target === -1 ? 2 : e.group || e.result==='chime' ? 1 : 0;
type ArcadeFrame = {
  player: Position;
  session?: { camera: Position & { kind: string; yaw: number } } | null;
  duel?: {
    player: { facing: number }; sounds: ArcadeCue[];
    light?: { chime: Position & { kind: string } | null };
  } | null;
};

// Camera yaw is clockwise from local -Z, including the reverse police view.
export function spatialCue(eye: Position, yaw: number, event: Position) {
  const x = event.x - eye.x, z = event.z - eye.z;
  const distance = Math.hypot(x,z);
  return {
    volume: 1 / (1 + .035 * distance + .012 * distance * distance),
    pan: .9 * (x * Math.cos(yaw) + z * Math.sin(yaw)) / Math.max(1, distance)
  };
}

// Resonances of the two display bases: frequency, amplitude, decay in seconds.
// The nearby metal modes beat against one another as the ringing fades.
const resonances = {
  metal: [[391, .14, .056], [883, .21, .13], [891, .095, .105],
    [1559, .16, .084], [2641, .11, .043], [4377, .065, .025]],
  plastic: [[227, .29, .034], [486, .24, .023], [1043, .13, .013], [1871, .09, .009]]
};

function stoneDisplay(ctx: AudioContext, noise: AudioBuffer, surface: Surface) {
  const metal = surface === 'metal';
  const rate = ctx.sampleRate;
  const sound = ctx.createBuffer(1, Math.ceil(rate * (metal ? .8 : .24)), rate);
  const samples = sound.getChannelData(0), grit = noise.getChannelData(0);
  let filtered = 0;
  for (let i = 0; i < rate * .065; i++) {
    const t = i / rate;
    filtered += (grit[i] - filtered) * (metal ? .79 : .29);
    samples[i] = Math.min(1, t / .0005) * filtered * .42 * Math.exp(-t / .009);
  }
  for (const [hz, amplitude, decay] of resonances[surface]) {
    const phase = 2 * Math.PI * hz / rate;
    const fade = Math.exp(-1 / (rate * decay));
    let volume = amplitude;
    for (let i = 0; i < samples.length && volume > .0001; i++) {
      samples[i] += volume * Math.sin(phase * i);
      volume *= fade;
    }
  }
  // Two quieter taps as the sculpture settles. Work backwards to reuse the
  // original contact without feeding the echoes back into the recording.
  const first = Math.round(.054 * rate), second = Math.round(.087 * rate);
  for (let i = samples.length - 1; i >= first; --i) {
    samples[i] += .29 * samples[i - first] + (i >= second ? .11 * samples[i - second] : 0);
  }
  return sound;
}

// Cache one mono clip per texture, then position each instance in stereo.
// A second layer distinguishes the paint, foam, crystal and luminous pad.
function arcadeClip(ctx: AudioContext, noise: AudioBuffer, texture: string) {
  const rate = ctx.sampleRate;
  const clip = ctx.createBuffer(1, Math.ceil(rate * (texture === 'flare' ? .98 : .56)), rate);
  const data = clip.getChannelData(0), grain = noise.getChannelData(0);
  const turn = 2*Math.PI/rate, fall = Math.exp(-1/(rate*.035)), attack = 1/(rate*.002);
  function sweep(start: number, frequency: number, bend: number, decay: number, volume: number) {
    let phase = 0;
    const offset = Math.round(start*rate);
    // Recur the two envelopes and skip inaudible tails on the first play.
    const fade = Math.exp(-1/(rate*decay));
    for (let i = offset; i < data.length && volume > .00005; i++) {
      phase += turn*(frequency+bend);
      data[i] += Math.sin(phase)*volume*Math.min(1,(i-offset)*attack);
      volume *= fade;
      bend *= fall;
    }
  }
  function rustle(amount: number, decay: number, brightness: number) {
    let sample = 0;
    for (let i=0; i < data.length; i++) {
      sample += (grain[i] - sample)*brightness;
      data[i] += amount * sample * Math.min(1,i/(rate*.002))*Math.exp(-i/(rate*decay));
    }
  }
  // Band-limited air, with a delayed attack and a silent tail. Generate it
  // once into the clip rather than scheduling another node for each contact.
  function brush(start: number, duration: number, volume: number, low: number, high: number) {
    let dark = 0, bright = 0;
    const n = Math.round(duration * rate), offset = Math.round(start * rate);
    for (let i=0; i<n && i+offset<data.length; i++) {
      dark += low * (grain[i+offset] - dark);
      bright += high * (grain[i+offset] - bright);
      const envelope = Math.sin(Math.PI*i/n);
      data[i+offset] += volume * (bright-dark) * envelope * envelope;
    }
  }
  switch (texture) {
    case 'shield':
      // A flexible, hollow panel and the lighter rattle of its handle.
      rustle(.56,.014,.78);
      sweep(0,204,75,.052,.36);
      sweep(.002,414,26,.073,.23);
      sweep(.001,931,17,.037,.14);
      sweep(.018,663,-34,.041,.14);
      sweep(.055,236,19,.036,.093);
      brush(.024,.085,.32,.03,.45);
      break;
    case 'body':
      rustle(.46,.048,.17);
      sweep(0,78,108,.057,.41);
      sweep(.006,144,58,.053,.22);
      brush(.011,.142,.25,.04,.37);
      break;
    case 'miss':
      brush(0,.135,.67,.035,.48);
      brush(.055,.142,.31,.061,.24);
      break;
    case 'mist':
      brush(0,.205,.47,.15,.81);
      rustle(.18,.074,.69);
      break;
    case 'starDrone':
      // High paired overtones, then a shimmer underneath the flying star.
      sweep(0,1175,-96,.076,.26);
      sweep(.104,1568,-186,.104,.19);
      brush(.014,.44,.36,.026,.17);
      break;
    case 'starCrown':
      // The character's three glints use a warmer, lower answer.
      sweep(0,392,75,.096,.31);
      sweep(.091,494,53,.082,.25);
      sweep(.18,659,42,.125,.22);
      break;
    case 'starCloud':
      sweep(0,147,254,.073,.29);
      brush(0,.51,.48,.031,.49);
      for (let i=0;i<4;i++) sweep(.02+.021*i*i,1568/(1+.25*i),38,.076,.15);
      break;
    case 'response':
      // One short choral response per crowd beat. The loose unison keeps
      // the group recognisable under the denser per-material transients.
      for (let j=0;j<4;j++) {
        const base = 129+17*j, at = j*.013;
        for (const h of [1,2,3,4,7]) {
          sweep(at,base*h,-38*h,.11+.009*j,h===3?.084:.054);
          sweep(at+.112,base*h*.91,11*h,.072,.029);
        }
      }
      brush(.01,.28,.31,.046,.4);
      break;
    case 'nova':
      sweep(0,172,187,.055,.29);
      rustle(.37,.08,.71);
      for (let i=0;i<5;i++) sweep(.031+i*.025,890+307*i,-110,.016,.09);
      break;
    case 'flare': {
      // One cached burst. The opening glass crack and scattered bright
      // chimes sit above a falling bass note and a phone-speaker harmonic.
      // Give the tail the same position and cancellation as its onset.
      rustle(.72,.029,.94);
      rustle(.81,.203,.22);
      sweep(.001,2518,470,.035,.21);
      sweep(.003,3193,-65,.041,.12);
      sweep(.01,51,162,.163,.66);
      sweep(.01,102,324,.105,.26);
      sweep(.055,68,41,.122,.16);
      for (let i=0; i<9; i++) {
        const at = .026 + .006*i*i;
        const hz = 1257 + (i*983 % 1971);
        const level = .142/(1+.31*i);
        sweep(at,hz,.011*hz,.042+.013*(i%3),level);
        sweep(at+.002,hz*.69,-24,.036,level*.63);
      }
      for (let i=0; i<data.length; i++) {
        const tail = Math.min(1,(data.length-1-i)/(.055*rate));
        data[i] = Math.tanh(1.36*data[i])*tail;
      }
      break;
    }
    case 'glass':
      sweep(0, 1625, 19, .11, .28);
      sweep(.002, 2399, 12, .13, .17);
      sweep(.01, 3102, 0, .06, .08);
      break;
    case 'wall':
      sweep(0, 222, 71, .049, .37);
      rustle(.44, .046, .57);
      break;
    case 'asphalt':
      rustle(.51, .058, .83);
      sweep(0, 141, 91, .024, .27);
      break;
    case 'ink':
      rustle(.61, .08, .48);
      for (let i=0; i<5; i++) sweep(.018+i*.031, 570+i*167, -385, .019, .16);
      break;
    case 'bloom':
      for (const [i,hz] of [659,988,1318].entries()) sweep(i*.063,hz,-.15*hz,.092,.17);
      break;
    case 'pad':
      sweep(0, 227, 295, .047, .39);
      sweep(.032, 496, -269, .065, .22);
      break;
    case 'chalk':
      rustle(.49,.047,.33);
      sweep(.008,409,98,.021,.13);
      break;
    default:
      // Soft fabric.
      rustle(.46,.055,.13);
      sweep(0,91,107,.048,.42);
  }
  if (texture!=='flare') for (let i=0; i<data.length; i++) {
    data[i]=Math.max(-1,Math.min(1,data[i]))*Math.min(1,(data.length-1-i)/(rate*.021));
  }
  return clip;
}

export class MarchAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private crowd?: GainNode;
  private noise?: AudioBuffer;
  private bases: Partial<Record<Surface, AudioBuffer>> = {};
  private clips = new Map<string, AudioBuffer>();
  private arcadeVoices = new Map<AudioBufferSourceNode, () => void>();
  private recent = new Set<string>();
  private nextResponse = 0;
  private currentDuel?: ArcadeFrame['duel'];
  private art?: AudioBuffer;
  private artRequest?: AbortController;
  private burst = 0;
  private pulse = 0;
  private enabled = false;
  private nextBeat = 0;
  private beat = 0;

  // Called from a user gesture. Audio can be unavailable in embedded browsers.
  enable(on: boolean) {
    if (!on) {
      this.arcade();
      this.enabled = false;
      if (this.master) this.master.gain.value = 0;
      void this.ctx?.suspend().catch(() => {});
      return;
    }
    try {
      if (!this.ctx) {
        const ctx = this.ctx = new AudioContext();
        this.master = ctx.createGain();
        this.master.connect(ctx.destination);

        // A low band of voices behind the drums, using the same noise as the snare.
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const bed = ctx.createBufferSource();
        bed.buffer = this.noise;
        bed.loop = true;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 460;
        this.crowd = ctx.createGain();
        this.crowd.gain.value = 0;
        bed.connect(band).connect(this.crowd).connect(this.master);
        bed.start();
        void this.loadArt(ctx);
      }
      this.master!.gain.value = 0.55;
      this.enabled = true;
      void this.ctx.resume().catch(() => {});
    } catch {
      this.dispose();
    }
  }

  // Drain even while muted, so unmuting never replays a previous encounter.
  arcade(frame?: ArcadeFrame) {
    const duel = frame?.duel;
    if (duel !== this.currentDuel) {
      for (const [source,release] of this.arcadeVoices) {
        source.stop();
        release();
      }
      this.arcadeVoices.clear();
      this.recent.clear();
      this.nextResponse = 0;
      this.currentDuel = duel;
      this.pulse = 0;
    }
    if (!frame || !duel) return;
    // One pending chime per star. It shares the voice budget and spatial
    // mix without inserting a fake contact in the gameplay queue.
    let cues = duel.sounds;
    if (duel.light?.chime) {
      cues = [{...duel.light.chime, material:'', result:'chime'}, ...cues];
      duel.light.chime = null;
    }
    if (!cues.length) return;
    const ctx = this.ctx;
    if (this.enabled && ctx?.state === 'running' && this.master && this.noise) {
      const view = frame.session?.camera;
      const eye = view?.kind === 'spectator' ? view : frame.player;
      const yaw = view?.yaw ?? duel.player.facing;
      const now = ctx.currentTime ?? 0;
      // Three fixed passes through the consumed queue. Turi's own cues
      // always take precedence over other contacts in the same frame.
      for (let rank=2; rank>=0; rank--) for (const event of cues) {
        if (priority(event)!==rank || event.result==='interrupted') continue;
        if (event.id!=null) {
          const key = event.id+'/'+event.author+'/'+event.material+'/'+event.kind;
          if (this.recent.has(key)) continue;
          if (this.recent.size>=48) this.recent.delete(this.recent.values().next().value!);
          this.recent.add(key);
        }
        const { pan, volume } = spatialCue(eye, yaw, event);
        if (volume<.035) continue;
        const air = !event.material && event.result!=='chime';
        const response = !air && event.group && now>=this.nextResponse;
        const layer = air ? 'miss' : event.variant==='mist' ? 'mist' : event.kind;
        // Reserve four voices for direct feedback, also across frames.
        // Background contacts keep the spatial surface even under load.
        const slots = (rank===2 ? voiceLimit : voiceLimit-4)-this.arcadeVoices.size;
        if (slots<=0) continue;
        const textures = !event.material ? [layer] : [event.material,layer];
        if (response && slots>2) {
          textures.push('response');
          this.nextResponse=now+.95;
        }
        const bus = ctx.createGain();
        bus.gain.value = volume * (air ? .35 : event.group ? .36 : event.result==='miss' ? .48 : .65);
        const stereo = ctx.createStereoPanner?.();
        if (stereo) {
          stereo.pan.value = pan;
          bus.connect(stereo).connect(this.master);
        } else bus.connect(this.master);
        // Modest fixed detune avoids identical, phase-aligned repetitions
        // when several simulated contacts arrive in a single draw.
        const pitch = 1 + (((event.id ?? 2)*17 % 9)-4)*.012;
        let playing = 0;
        for (let i=0;i<textures.length && i<slots;i++) {
          const texture = textures[i];
          let clip = this.clips.get(texture);
          if (!clip) {
            clip = texture==='metal' ? this.bases.metal ??= stoneDisplay(ctx,this.noise,'metal')
              : arcadeClip(ctx,this.noise,texture);
            this.clips.set(texture,clip);
          }
          const source = ctx.createBufferSource();
          source.buffer = clip;
          if (source.playbackRate) source.playbackRate.value=pitch;
          source.connect(bus);
          playing++;
          const release = () => {
            if (!this.arcadeVoices.delete(source)) return;
            source.onended=null;
            source.disconnect();
            if (--playing===0) {
              bus.disconnect();
              stereo?.disconnect();
            }
          };
          this.arcadeVoices.set(source,release);
          source.onended = release;
          source.start(now);
        }
      }
    }
    duel.sounds.length = 0;
  }

  private async loadArt(ctx: AudioContext) {
    try {
      const request = this.artRequest = new AbortController();
      const response = await fetch('/assets/tirana-streets/revolucion/audio/street-art.mp3', {
        signal: request.signal
      });
      if (!response.ok) return;
      const bank = await ctx.decodeAudioData(await response.arrayBuffer());
      if (!request.signal.aborted && bank.duration >= 6.9) this.art = bank;
    } catch {
      // The synthesized cues below also work offline and during the download.
    }
  }

  private note(at: number, hz: number, length: number, volume: number, endHz = hz,
    waveform: OscillatorType = 'triangle') {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(this.master!);
    let source: AudioScheduledSourceNode;
    if (hz) {
      const tone = ctx.createOscillator();
      tone.type = waveform;
      tone.frequency.setValueAtTime(hz, at);
      tone.frequency.exponentialRampToValueAtTime(endHz, at + length * 0.45);
      source = tone;
    } else {
      const snare = ctx.createBufferSource();
      snare.buffer = this.noise!;
      source = snare;
    }
    source.connect(gain);
    source.start(at);
    source.stop(at + length);
  }

  // Shape a short swell from the same noise as the street crowd. A rising
  // vowel answers the chant, while a falling one trails a lost exchange.
  private swell(at: number, from: number, to: number) {
    const ctx = this.ctx!;
    const voices = ctx.createBufferSource();
    voices.buffer = this.noise!;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 5;
    band.frequency.setValueAtTime(from, at);
    band.frequency.exponentialRampToValueAtTime(to, at + .28);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(.55, at + .06);
    envelope.gain.linearRampToValueAtTime(.36, at + .18);
    envelope.gain.linearRampToValueAtTime(0, at + .42);
    voices.connect(band).connect(envelope).connect(this.master!);
    voices.start(at);
    voices.stop(at + .42);
  }

  tick(timeSeconds: number, intensity: number, clash = false) {
    if (!this.enabled || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now + 0.06 < this.nextBeat) return;
    const beat = Math.max(this.nextBeat, now);
    this.nextBeat = beat + 60 / (90 + intensity * 36);
    this.crowd!.gain.setTargetAtTime(0.14 + 0.1 * intensity + 0.04 * Math.sin(timeSeconds * 2), beat, 0.22);
    // The match clock supplies the drum cue precisely when the tap window opens.
    if (clash) return;
    if (this.beat++ % 2 === 0) this.note(beat, 156, 0.3, 0.36, 58);
    else this.note(beat, 0, 0.19, 0.14);
    if (intensity > 0.5) this.note((beat + this.nextBeat) / 2, 0, 0.08, 0.055);
  }

  cue(name: Cue, surface?: Surface) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // One-second slots for two wet splashes followed by five display bursts.
    if (this.art && (name === 'egg' || name === 'tomato' || name === 'firework')) {
      const slot = name === 'egg' ? 0 : name === 'tomato' ? 1 : 2 + this.burst++ % 5;
      const source = this.ctx.createBufferSource();
      source.buffer = this.art;
      source.connect(this.master!);
      source.start(now, slot, 1);
      return;
    }
    switch (name) {
      case 'novaPulse': {
        const pitch = novaScale[this.pulse++ % novaScale.length];
        this.note(now,pitch,.128,.055,pitch*3.3,'triangle');
        this.note(now,0,.058,.04);
        return;
      }
      case 'passBy':
        this.note(now, 83, .77, .08, 116, 'triangle');
        this.note(now + .44, 106, .81, .06, 54);
        this.note(now + .08, 0, 1.21, .02);
        return;
      case 'brake':
        this.note(now, 124, .57, .13, 43);
        this.note(now, 0, .49, .085);
        this.note(now + .09, 920, .35, .033, 550, 'sine');
        return;
      case 'carDoor':
        this.note(now, 0, .064, .13);
        this.note(now + .034, 126, .21, .22, 38);
        return;
      case 'drain':
        this.note(now, 138, .43, .15, 45);
        this.note(now + .07, 0, 1.83, .105);
        for (let i = 0; i < 8; i++) {
          this.note(now + .15 + .21*i, 280 + (i*113 % 190), .12, .049, 730);
        }
        return;
      case 'crackle':
        this.note(now, 0, .24, .14);
        for (let i = 0; i < 11; i++) {
          const hz = 1170 + (i * 859 % 2970);
          this.note(now + .004*i*i, hz, .16, .052 - .004*i, hz*.91);
        }
        return;
      case 'surrender':
        // A crowd reply as the shields lower, then the first notes of the
        // victory theme as the officers raise their hands.
        this.swell(now, 480, 920);
        this.swell(now + .35, 550, 1060);
        for (const [i, pitch] of [294, 440, 587, 740].entries()) {
          this.note(now + .68 + i * .13, pitch, 1.4, .17, pitch, 'sine');
        }
        return;
      case 'lineWarning':
        // A two-part whistle cuts through the chanting at a modest level.
        this.note(now, 1540, .32, .11, 2050, 'sine');
        this.note(now + .135, 1830, .43, .12, 2160, 'sine');
        return;
      case 'disoriented':
        // Two soft heartbeat pairs. A quiet overtone keeps the pulse audible on phones.
        for (const at of [now, now + .45]) {
          this.note(at, 105, .34, .38, 58, 'sine');
          this.note(at, 210, .18, .095, 116, 'sine');
          this.note(at + .126, 127, .25, .22, 69, 'sine');
        }
        return;
      case 'marcherHeld':
        this.note(now, 523, .33, .21, 440);
        this.note(now + .12, 349, .39, .19, 294);
        this.note(now + .24, 233, .48, .17, 196);
        return;
      case 'clashBeat':
        // A dry rim click over a hollow drum so the pulse reads on small speakers.
        this.note(now, 850, .065, .17, 560);
        this.note(now, 233, .31, .39, 126);
        this.note(now, 0, .09, .095);
        return;
      case 'clashCall':
        this.swell(now, 530, 1040);
        this.note(now, 0, .1, .19);
        this.note(now + .013, 294, .29, .18, 392);
        this.note(now + .046, 301, .35, .13, 399);
        this.note(now + .1, 587, .32, .1);
        return;
      case 'clashCounter':
        for (const at of [now, now + .128]) {
          this.note(at, 142, .33, .38, 49);
          this.note(at + .008, 0, .15, .11);
        }
        return;
      case 'clashBreak':
        this.swell(now, 1010, 320);
        this.note(now, 329, .42, .22, 196);
        this.note(now + .145, 196, .55, .26, 82);
        return;
      case 'splash':
        if (this.art) {
          const water = this.ctx.createBufferSource();
          water.buffer = this.art;
          water.playbackRate.value = .78;
          water.connect(this.master!);
          water.start(now, 0, .59);
        }
        this.note(now, 0, .28, .16);
        this.note(now + .075, 0, .48, .08);
        return;
      case 'laser':
        this.note(now, 294, .36, .16, 587);
        this.note(now + .045, 440, .36, .13, 880);
        this.note(now + .09, 740, .36, .09, 1480);
        return;
      case 'paint':
      case 'neon':
        // A short wet splat, with the existing local recording when available.
        if (this.art) {
          const splash = this.ctx.createBufferSource();
          splash.buffer = this.art;
          splash.playbackRate.value = 1.18;
          splash.connect(this.master!);
          splash.start(now, 1, .49);
        }
        this.note(now, 0, .088, .29);
        this.note(now + .018, 0, .21, .14);
        this.note(now + .072, 0, .13, .063);
        return;
      case 'cheer':
      case 'encore':
        // Short, layered crowd claps. Each cue is driven by the campaign clock.
        this.note(now, 0, .095, .25);
        this.note(now + .018, 0, .12, .14);
        this.note(now, 182, .23, .32, 64);
        if (name === 'encore') {
          this.note(now, 587, .32, .18);
          this.note(now + .09, 880, .4, .16);
        }
        return;
      case 'toss':
        this.note(now, 310, .18, .12, 790);
        this.note(now + .025, 0, .12, .045);
        return;
      case 'egg':
      case 'tomato': {
        const pitch = name === 'egg' ? 530 : 320;
        this.note(now, 0, .12, .13);
        this.note(now, pitch, .18, .25, 88);
        this.note(now + .065, pitch * .7, .14, .14, 135);
        return;
      }
      case 'stone':
        if (surface) {
          const source = this.ctx.createBufferSource();
          source.buffer = this.bases[surface] ??= stoneDisplay(this.ctx, this.noise!, surface);
          source.connect(this.master!);
          source.start(now);
          return;
        }
        this.note(now, 0, .18, .09);
        this.note(now + .035, 143, .23, .15, 67);
        this.note(now + .08, 0, .31, .056);
        return;
      case 'flour':
        // A soft paper thump followed by the quieter powder settling.
        this.note(now, 148, .16, .17, 60);
        this.note(now + .016, 0, .21, .086);
        this.note(now + .084, 0, .52, .048);
        return;
      case 'flame':
        // Let the glass chime ring over the paper and the falling petals.
        this.note(now, 0, .12, .045);
        this.note(now, 176, .36, .13, 65);
        this.note(now + .12, 0, .48, .047);
        this.note(now + .28, 1568, .76, .043, 1568, 'sine');
        this.note(now + .43, 2093, .9, .033, 2093, 'sine');
        this.note(now + .055, 1047, .62, .09);
        this.note(now + .055, 2380, .32, .032);
        this.note(now + .06, 3394, .17, .014);
        return;
      case 'firework':
        this.note(now, 0, .25, .1);
        this.note(now, 660, .21, .16, 880);
        this.note(now + .055, 1175, .28, .12);
        this.note(now + .12, 1760, .36, .09);
        return;
    }
    const ending = name === 'win' || name === 'lose';
    if (ending) {
      this.crowd!.gain.cancelScheduledValues(now);
      this.crowd!.gain.setTargetAtTime(0, now, 0.2);
    }
    const step = ending ? 0.19 : name === 'warning' ? 0.15 : 0.09;
    phrases[name].forEach((hz, i) => {
      this.note(now + i * step, hz, ending ? 0.65 : 0.28, 0.29, name === 'hit' ? 44 : hz);
    });
  }

  dispose() {
    this.arcade();
    this.clips.clear();
    this.enabled = false;
    this.artRequest?.abort();
    this.artRequest = this.art = undefined;
    this.bases = {};
    this.burst = this.pulse = 0;
    void this.ctx?.close().catch(() => {});
    this.ctx = this.master = this.noise = this.crowd = undefined;
    this.nextBeat = this.beat = 0;
  }
}
