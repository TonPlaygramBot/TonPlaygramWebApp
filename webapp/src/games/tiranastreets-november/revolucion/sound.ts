import { bombSound } from '../../../assets/coreSoundData.js';
import { FootstepClock, WATER_FOLEY, wetSole } from '../recordedFootsteps.mjs';
import { recordedStreetClip, STREET_AUDIO_FILES } from '../recordedStreetAudio.mjs';
import { novaAnswer } from './nova.mjs';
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
// Four reusable whistles. Contact voices use different textures, so the
// exchange stays legible across a busy street or on a small phone speaker.
const novaVoices = ['novaRush', 'novaLift', 'novaSkip', 'novaRise'];
const novaPops = ['nova', 'novaDouble', 'novaCascade'];

type Cue = 'shutter' | keyof typeof phrases | ArtCue | 'cheer' | 'encore'
  | 'clashBeat' | 'clashCall' | 'clashCounter' | 'clashBreak'
  | 'lineWarning' | 'disoriented' | 'marcherHeld' | 'surrender'
  | import('./neon.mjs').NeonCue | 'splash' | 'drain' | 'crackle' | 'brake' | 'carDoor' | 'passBy' | 'novaPulse';

type Surface = 'metal' | 'plastic';
type Position = { x: number; z: number };
type ArcadeCue = Position & {
  result: string; material: string; kind: string; variant?: string; group?: boolean; pebble?: boolean;
  id?: number; author?: number; target?: number | null; time?: number; novaBeat?: number; airburst?: boolean;
};
const voiceLimit = 12;
const priority = (e: ArcadeCue) => e.author === -1 || e.target === -1 ? 2 : e.group || e.result==='chime' ? 1 : 0;
type Ride = { active: number; speed: number; chasers: readonly unknown[] };
type ArcadeFrame = {
  elapsed?: number;
  slip?: {age:number};
  wet?: number;
  player: Position;
  tour?: { ride?: Ride | null } | null;
  session?: { weather?: string; camera: Position & { kind: string; yaw: number } } | null;
  duel?: {
    player: { facing: number; action?: { kind: string } | null }; sounds: ArcadeCue[];
    drone?: Position & { landedAt: number };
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
  const whistle = novaVoices.indexOf(texture);
  const pop = novaPops.indexOf(texture);
  const duration = texture === 'flare' ? 1.54 : whistle >= 0 ? .203 : pop >= 0 ? .417 : .56;
  const clip = ctx.createBuffer(1, Math.ceil(rate * duration), rate);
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
      sample += (grain[i % grain.length] - sample)*brightness;
      data[i] += amount * sample * Math.min(1,i/(rate*.002))*Math.exp(-i/(rate*decay));
    }
  }
  // Band-limited air, with a delayed attack and a silent tail. Generate it
  // once into the clip rather than scheduling another node for each contact.
  function brush(start: number, duration: number, volume: number, low: number, high: number) {
    let dark = 0, bright = 0;
    const n = Math.round(duration * rate), offset = Math.round(start * rate);
    for (let i=0; i<n && i+offset<data.length; i++) {
      const grainSample = grain[(i+offset) % grain.length];
      dark += low * (grainSample - dark);
      bright += high * (grainSample - bright);
      const envelope = Math.sin(Math.PI*i/n);
      data[i+offset] += volume * (bright-dark) * envelope * envelope;
    }
  }
  // Full-band transients are baked into the same clip as the event. No
  // extra nodes or pending timers to clean up when the player pauses.
  function crackle(start: number, span: number, count: number, gain: number, variant = 0) {
    for (let j=0;j<count;j++) {
      const v = (j + .13 + ((j*67 + 31*variant) % 17)/23)/count;
      const at = start + span * v * v;
      const length = .004 + ((j*13 + 2*variant) % 7) * .002;
      const level = gain*(1-.74*v);
      brush(at,length,level,.19,.97);
      sweep(at,817 + (j*523 + 285*variant)%948,205,.006,level*.23);
    }
  }
  // Short, darkening reflections from two sides of the street and a
  // distant wall. Walk backwards so these are copies of the direct sound.
  // No delay line or reverb node survives an interruption.
  function reflections(scale: number) {
    const first = Math.round(.057*scale*rate);
    const second = Math.round(.109*scale*rate);
    const last = Math.round(.183*scale*rate);
    for (let i=data.length-1; i>=first+1; i--) {
      data[i] += .105*(data[i-first]+data[i-first-1]);
      if (i>second+2) data[i] += .064*(data[i-second]+data[i-second-3]);
      if (i>last+5) data[i] += .036*(data[i-last]+data[i-last-6]);
    }
  }
  if (whistle >= 0) {
    const hz = 632 + 167*whistle;
    sweep(0,147,223,.024,.51);
    brush(0,.055,.74,.08,.91);
    brush(.024,.16,.36,.07,.38);
    sweep(.015,hz*1.54,-.92*hz,.045,.25);
    sweep(.022,hz*1.61,-.82*hz,.053,.076);
    crackle(.014,.114,4,.27,whistle);
  } else if (pop >= 0) {
    rustle(.79,.034,.91);
    sweep(0,103+16*pop,281,.058,.49);
    sweep(.005,218+23*pop,197,.049,.23);
    brush(.015,.23,.48,.014,.23);
    // The six shapes share three cached sounds. Keep the second layer
    // and falling shimmer in the same buffer to preserve the voice limit.
    if (pop === 0) {
      sweep(.012,78,62,.092,.32);
      brush(.033,.28,.38,.021,.11);
    } else if (pop === 1) {
      sweep(novaAnswer,163,211,.045,.35);
      brush(novaAnswer-.006,.035,.8,.05,.97);
      sweep(novaAnswer+.002,322,62,.037,.19);
    } else {
      for (let i=0;i<5;i++) {
        const at = .074+.046*i;
        sweep(at,1690-201*i,184,.021,.096);
        brush(at,.065,.25,.27,.91);
      }
    }
    crackle(.025,.309,8+3*pop,.61,pop);
    reflections(.79+.11*pop);
  } else switch (texture) {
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
    case 'flare': {
      // Glass transient, deep bloom and a lower-mid octave for phones.
      // A second diffuse reflection gives the street a sense of space.
      rustle(.86,.029,.94);
      rustle(.98,.289,.19);
      sweep(.001,2518,470,.035,.21);
      sweep(.003,3193,-65,.041,.12);
      sweep(.007,54,187,.209,.74);
      sweep(.009,108,374,.163,.35);
      sweep(.012,216,201,.121,.24);
      // A late, low chest tone under the bright glass attack.
      sweep(.045,84,53,.183,.28);
      sweep(.066,167,39,.138,.18);
      brush(.014,.312,1.31,.009,.17);
      sweep(.09,69,37,.17,.17);
      sweep(.167,134,14,.126,.11);
      brush(.152,.719,.46,.012,.11);
      brush(.37,1.13,.27,.007,.054);
      crackle(.061,1.32,27,.39);
      for (let i=0; i<9; i++) {
        const at = .026 + .006*i*i;
        const hz = 1257 + (i*983 % 1971);
        const level = .142/(1+.31*i);
        sweep(at,hz,.011*hz,.042+.013*(i%3),level);
        sweep(at+.002,hz*.69,-24,.036,level*.63);
      }
      reflections(1.47);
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
      crackle(.008,.168,11,.45);
      for (let i=0;i<6;i++) {
        sweep(.031+.014*i*i,2521+(i*701)%1349,24,.032,.13/(1+.39*i));
      }
      reflections(.84);
      break;
    case 'wall':
      sweep(0, 222, 71, .049, .37);
      rustle(.44, .046, .57);
      break;
    case 'landing':
      // A short clatter followed by the quieter second contact of the skids.
      sweep(0, 97, 118, .072, .51);
      sweep(.014, 706, 113, .084, .24);
      rustle(.43, .049, .65);
      sweep(.234, 163, 81, .038, .24);
      sweep(.247, 719, 39, .053, .13);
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
      // Short tin tick, wet slap and the last small drops.
      sweep(0,880,-440,.044,.18);
      rustle(.49,.15,.59);
      for (let i=0;i<4;i++) sweep(.028+i*.026,390-41*i,-130,.041,.105);
      break;
    case 'bat':
      // A shorter, denser wooden knock than the long staff.
      rustle(.32,.07,.38);
      sweep(0,192,92,.052,.33);
      sweep(.009,413,56,.037,.15);
      break;
    case 'staff':
      rustle(.44,.10,.43);
      sweep(.035,165,-71,.067,.24);
      break;
    case 'pad':
      sweep(0, 227, 295, .047, .39);
      sweep(.032, 496, -269, .065, .22);
      break;
    case 'chalk':
      rustle(.49,.047,.33);
      sweep(.008,409,98,.021,.13);
      sweep(.001,174,149,.049,.37);
      sweep(.023,325,113,.024,.19);
      crackle(.014,.19,7,.53);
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

// Both loops are mono and occupy 3 seconds of sample memory in total.
// Integer cycle counts keep the seam continuous as the motor changes pitch.
function kartLoop(ctx: AudioContext, chase: boolean) {
  const rate = 24000;
  const clip = ctx.createBuffer(1,rate*(chase ? 2 : 1),rate);
  const data = clip.getChannelData(0);
  const turn = 2*Math.PI;
  for (let i=0;i<data.length;i++) {
    const t = turn*i/rate;
    if (chase) {
      // A pair of soft sweeps with space between calls for crowd feedback.
      const phase = 613*t - 73*Math.cos(t);
      const swell = Math.sin(.5*t);
      data[i] = swell*swell*(.71*Math.sin(phase)+.18*Math.sin(phase*2));
    } else {
      const flutter = Math.sin(3*t) + .56*Math.sin(7*t);
      const phase = 68*t + .19*flutter + .11*Math.sin(17*t);
      const hum = .56*Math.sin(phase)+.28*Math.sin(2*phase+.13)+.19*Math.sin(3*phase-.33);
      data[i] = (.69+.11*flutter)*hum + .066*Math.sin(5*phase+flutter) + .037*Math.sin(9*phase);
    }
  }
  return clip;
}

function startLoop(ctx: AudioContext, master: GainNode, clip: AudioBuffer) {
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  level.gain.value=0;
  source.buffer=clip;
  source.loop=true;
  source.connect(level).connect(master);
  source.start(ctx.currentTime);
  return {
    pitch:source.playbackRate, gain:level.gain,
    stop() {
      source.stop();
      source.disconnect();
      level.disconnect();
    }
  };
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
  private lastLanding = -Infinity;
  private currentDuel?: ArcadeFrame['duel'];
  private art?: AudioBuffer;
  private artRequest?: AbortController;
  private readonly steps = new FootstepClock(true);
  private shoeBank?: AudioBuffer;
  private footTake = 0;
  private burst = 0;
  private pulse = 0;
  private enabled = false;
  private nextBeat = 0;
  private beat = 0;

  private motor?: ReturnType<typeof startLoop>;
  private pursuit?: ReturnType<typeof startLoop>;
  private motorClip?: AudioBuffer;
  private pursuitClip?: AudioBuffer;
  private rev = -1;
  private chasing = false;

  private updateRide(ride?: Ride | null) {
    const ctx = this.ctx;
    if (!ride || ride.active<0 || !this.enabled || !this.master || ctx?.state!=='running') {
      if (this.motor) {
        this.motor.stop();
        this.pursuit?.stop();
        this.motor=this.pursuit=undefined;
        this.chasing=false;
        this.rev=-1;
      }
      return;
    }
    const motor = this.motor ??= startLoop(ctx,this.master,this.motorClip ??= kartLoop(ctx,false));
    const rev = Math.min(1,Math.abs(ride.speed)/20);
    // Smooth the simulation steps in audio time and skip redundant automation.
    if (Math.abs(this.rev-rev)>.004) {
      motor.pitch.setTargetAtTime(.86+1.83*rev,ctx.currentTime,.075);
      motor.gain.setTargetAtTime(.12+.17*rev,ctx.currentTime,.054);
      this.rev=rev;
    }
    const chase=ride.chasers.length>0;
    if (this.chasing===chase) return;
    this.chasing=chase;
    const pursuit = this.pursuit ??= startLoop(ctx,this.master,this.pursuitClip ??= kartLoop(ctx,true));
    pursuit.gain.setTargetAtTime(chase ? .113 : 0,ctx.currentTime,.12);
  }

  // Called from a user gesture. Audio can be unavailable in embedded browsers.
  enable(on: boolean, volume = 1) {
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
        this.artRequest = new AbortController();
        const {signal} = this.artRequest;
        // Flaka and Career smoke grenades share this clip. Keep the generated
        // transient until decoding succeeds and for offline play.
        void this.loadRecording(ctx,signal,bombSound,3.3).then(buffer=>{
          if (buffer && !signal.aborted) this.clips.set('flare',buffer);
        });
        void this.loadRecording(ctx,signal,WATER_FOLEY,6.9).then(buffer=>{
          if (!signal.aborted) this.art=buffer;
        });
        void this.loadRecording(ctx,signal,STREET_AUDIO_FILES.stone,3.55).then(buffer=>{
          if (!signal.aborted) this.shoeBank=buffer;
        });
      }
      this.master!.gain.value = 0.55 * Math.max(0, Math.min(1, volume));
      this.enabled = true;
      void this.ctx.resume().catch(() => {});
    } catch {
      this.dispose();
    }
  }

  // Drain even while muted, so unmuting never replays a previous encounter.
  arcade(frame?: ArcadeFrame) {
    this.updateRide(frame?.tour?.ride);
    const duel = frame?.duel;
    if (duel !== this.currentDuel || !duel && this.arcadeVoices.size) {
      for (const [source,release] of this.arcadeVoices) {
        source.stop();
        release();
      }
      this.arcadeVoices.clear();
      this.recent.clear();
      this.nextResponse = 0;
      this.currentDuel = duel;
      this.lastLanding = duel?.drone?.landedAt ?? -Infinity;
      this.pulse = this.footTake = 0;
      this.steps.reset();
    }
    if (!frame || !duel) return;
    this.walk(frame);
    // One pending chime per star. It shares the voice budget and spatial
    // mix without inserting a fake contact in the gameplay queue.
    let cues = duel.sounds;
    if (duel.light?.chime) {
      cues = [{...duel.light.chime, material:'', result:'chime'}, ...cues];
      duel.light.chime = null;
    }
    const drone = duel.drone;
    if (drone && drone.landedAt > this.lastLanding) {
      this.lastLanding = drone.landedAt;
      cues = [{x:drone.x, z:drone.z, material:'', result:'chime', kind:'landing', author:-1}, ...cues];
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
        const air = !event.material && !event.airburst && event.result!=='chime';
        const response = !air && event.group && now>=this.nextResponse;
        // A short, lower-pitched report at the quad. Reuse the first pop,
        // reserving the longer flare recording for the actual smoke burst.
        const launch = event.kind==='quadLaunch';
        const layer = launch ? novaPops[0] : air ? 'miss' : event.variant==='mist' ? 'mist' :
          event.kind==='nova' ? novaPops[(event.novaBeat ?? event.id ?? 0)%novaPops.length] : event.pebble ? 'chalk' : event.kind;
        // Keep the short pulse cue audible even during a full crowd response.
        const reserve = duel.player.action?.kind==='nova' ? 1 : 0;
        const slots = voiceLimit - (rank===2 ? reserve : 4) - this.arcadeVoices.size;
        if (slots<=0) continue;
        const direct = event.author === -1 && !air &&
          (event.kind==='flare' || event.kind==='nova' || layer==='chalk');
        const textures = !event.material || direct && slots===1 ? [layer] : [event.material,layer];
        if (response && slots>2) {
          textures.push('response');
          this.nextResponse=now+.95;
        }
        // Retain perspective while bringing the player's distant pop above
        // the drum and crowd bed. Keep nearby peaks at the normal level.
        const smokeBurst = event.result==='chime' && event.kind==='flare';
        const gain = launch ? Math.sqrt(volume)*.50 : direct || smokeBurst ? Math.sqrt(volume)*.65 :
          volume*(air ? .35 : event.group ? .36 : event.result==='miss' ? .48 : .65);
        // Modest fixed detune avoids identical, phase-aligned repetitions
        // when several simulated contacts arrive in a single draw.
        const pitch = (launch ? .84 : 1) + (((event.id ?? 2)*17 % 9)-4)*.012;
        this.playArcade(ctx, this.master, this.noise, textures, slots, gain, pitch, pan, volume);
      }
    }
    duel.sounds.length = 0;
  }

  private playArcade(ctx: AudioContext, master: GainNode, noise: AudioBuffer, textures: string[],
    slots: number, gain: number, pitch: number, pan?: number, proximity = 1) {
    const bus = ctx.createGain();
    bus.gain.value = gain;
    // Use unboosted distance gain for perspective, even for the player's
    // lifted cues. Share one low pass across the material and effect layers.
    const air = proximity < .64 ? ctx.createBiquadFilter?.() : null;
    if (air) {
      air.type = 'lowpass';
      air.frequency.value = Math.min(.46*ctx.sampleRate, 1600 + 23500*proximity);
      air.Q.value = -3;
      bus.connect(air);
    }
    const output = air ?? bus;
    const stereo = pan == null ? null : ctx.createStereoPanner?.();
    if (stereo) {
      stereo.pan.value = pan ?? 0;
      output.connect(stereo).connect(master);
    } else output.connect(master);
    let playing = 0;
    for (let i=0;i<textures.length && i<slots;i++) {
      const texture = textures[i];
      let clip = this.clips.get(texture);
      if (!clip) {
        clip = texture==='metal' ? this.bases.metal ??= stoneDisplay(ctx,noise,'metal')
          : arcadeClip(ctx,noise,texture);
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
          air?.disconnect();
          stereo?.disconnect();
        }
      };
      this.arcadeVoices.set(source,release);
      source.onended = release;
      // Trim lead-in and the long, near-silent tail so a single impact
      // doesn't occupy a voice for the recording's entire 10.7 seconds.
      if (texture==='flare' && clip.duration>=3.3) source.start(ctx.currentTime, .095, 3.2);
      else source.start(ctx.currentTime);
    }
  }

  private async loadRecording(ctx: AudioContext, signal: AbortSignal, url: string, duration: number) {
    try {
      const response = await fetch(url,{signal});
      if (!response.ok || signal.aborted) return;
      const bank = await ctx.decodeAudioData(await response.arrayBuffer());
      if (!signal.aborted && bank.duration >= duration) return bank;
    } catch { /* An unavailable recording must not interrupt the game. */ }
  }

  private walk(frame: ArcadeFrame) {
    const ctx = this.ctx, master = this.master, shoes = this.shoeBank;
    if (!this.enabled || ctx?.state !== 'running' || !master || !shoes || frame.elapsed == null) return;
    const walking = (frame.tour?.ride?.active ?? -1)<0 && (frame.slip?.age ?? -1)<0 &&
      frame.session?.camera.kind!=='spectator';
    const level = this.steps.step(frame.player,frame.elapsed,walking);
    if (!level || this.arcadeVoices.size >= voiceLimit-4) return;
    const index = this.footTake;
    this.footTake = (index+1)%6;
    const clip = recordedStreetClip('step-paved',index)!;
    const side = index % 2 ? .13 : -.13;
    const wet = frame.session?.weather==='rain' || (frame.wet ?? 0)>0;
    this.stepSource(ctx,master,shoes,clip,side,level*(wet ? .48 : .65),0);
    if (wet && this.art && this.arcadeVoices.size < voiceLimit-4)
      this.stepSource(ctx,master,this.art,wetSole(index),side,level*.34,.026);
  }

  // Share the action voice budget and its pause, restart and teardown path.
  private stepSource(ctx: AudioContext, master: GainNode, bank: AudioBuffer, clip: {start:number;duration:number},
      side: number, level: number, delay: number) {
    const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner?.();
    const at = ctx.currentTime + delay;
    source.buffer = bank;
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(level,at+.002);
    gain.gain.setValueAtTime(level,at+clip.duration-.026);
    gain.gain.linearRampToValueAtTime(0,at+clip.duration);
    source.connect(gain);
    if (pan) {
      pan.pan.value = side;
      gain.connect(pan).connect(master);
    } else gain.connect(master);
    const release = () => {
      if (!this.arcadeVoices.delete(source)) return;
      source.onended = null;
      source.disconnect();
      gain.disconnect();
      pan?.disconnect();
    };
    this.arcadeVoices.set(source,release);
    source.onended = release;
    source.start(at,clip.start,clip.duration);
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
      case 'shutter':
        this.note(now, 0, .032, .12);
        this.note(now + .036, 0, .045, .09);
        this.note(now + .074, 1047, .1, .064);
        return;
      case 'novaPulse': {
        if (this.ctx.state!=='running' || !this.master || !this.noise || this.arcadeVoices.size>=voiceLimit) return;
        const index = this.pulse++;
        const whistle = novaVoices[index % novaVoices.length];
        const pitch = .957 + (index*7 % 11)*.009;
        this.playArcade(this.ctx, this.master, this.noise, [whistle], 1, .32, pitch);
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
        this.swell(now, 3800, 2250);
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
    this.motorClip=this.pursuitClip=undefined;
    this.enabled = false;
    this.artRequest?.abort();
    this.artRequest = this.art = this.shoeBank = undefined;
    this.steps.reset();
    this.bases = {};
    this.burst = this.pulse = 0;
    void this.ctx?.close().catch(() => {});
    this.ctx = this.master = this.noise = this.crowd = undefined;
    this.nextBeat = this.beat = 0;
  }
}
