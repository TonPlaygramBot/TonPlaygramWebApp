export type SoundPoint = { x: number; y?: number; z: number };
import type {AmbientWeather} from './soloCityAmbience.mjs';
export type CivicDialoguePlayback={readonly duration:number;readonly currentTime:number;readonly paused:boolean;readonly ended:boolean;stop:()=>void};
const civicDialogueUrl=(url:string)=>/^\/assets\/character-voice\/line-(?:0[7-9]|1[0-8]|39|4[0-6])\.wav$/.test(url);
import {LUDO_CAPTURE_MISSILE_LAUNCH_SOUND_URL,LUDO_CAPTURE_MISSILE_IMPACT_SOUND_URL} from '../../utils/ludoSfx.js';
import {CITY_MIX_AUDIO_FILES, cityMixClip, worldCityCue, type MotorMix} from './cityMixAudio.mjs';
import {gameAudioLayers, type GameAudioLayer} from './gameAudioLayers.mjs';
import {WATER_FOLEY, wetSole} from './recordedFootsteps.mjs';
import {STREET_AUDIO_FILES, recordedStreetClip} from './recordedStreetAudio.mjs';
import {AMBIENCE_SAMPLE_RATE,FOLEY_SAMPLE_RATE,FOLEY_VARIANTS,streetFoleyKey,synthesizeFoley,synthesizeStreetBed} from './streetFoley.mjs';
type BedName = 'city' | 'river' | 'rolling';
type EventPoint = SoundPoint & { at?: number; owner?: string; severity?: number; hitKind?: string };
type RecentCue = SoundPoint & { group: string; owner?: string; time: number };
const takeRates = [1, .976, 1.032, .989, 1.015];
type VoiceGroup = 'progress' | 'step';
type Placement = { offset?: number; rate?: number; pan?: number; endPan?: number; group?: VoiceGroup };
type Voice = { source: AudioScheduledSourceNode; nodes: AudioNode[]; clean: () => void; group?: VoiceGroup; gain?: GainNode };
type Loop = { source: OscillatorNode; gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode };
type Ambience = { source: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode; recorded: boolean };
const civicChorusUrl=(url:string)=>/^\/assets\/character-voice\/line-(?:19|2\d|30)\.wav$/.test(url);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Game-owned audio, shipped CC0 recordings, and decoded-file fallbacks on one bounded bus. */
export class SceneSound {
  readonly maxVoices = 24;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = new Set<Voice>();
  private loops = new Map<string, Loop>();
  private ambienceLoops = new Map<BedName, Ambience>();
  private motorLoops: Ambience[] = [];
  private fadingAmbience = new Set<Ambience>();
  private requestedVariations = false;
  private recordings = new Map<string, AudioBuffer>();
  private dialogueRecordings = new Map<string,{buffer:AudioBuffer;sha256:string}>();
  get civicDialogueReady(){return !!this.context&&this.context.state==='running'&&!this.paused&&!this.disposed&&this.gain>0;}
  private listener: SoundPoint = { x: 0, y: 0, z: 0 };
  private yaw = 0;
  private gain = 1;
  private paused = true;
  private disposed = false;
  private sampleAbort = new AbortController();
  private samples = new Map<string, AudioBuffer>();
  private sampleBytes = new Map(['launch','impact'].map((key,index)=>[key,fetch([LUDO_CAPTURE_MISSILE_LAUNCH_SOUND_URL,LUDO_CAPTURE_MISSILE_IMPACT_SOUND_URL][index],{signal:this.sampleAbort.signal}).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)]));
  private foleyBuffers = new Map<string, AudioBuffer>();
  private foleySequence = new Map<string, number>();
  private recent: RecentCue[] = [];
  private lastStrike?:number;
  private thunderClock=-Infinity;
  private thunder?:{at:number;bearing:number;strength:number};
  private progress?: { start: number; until: number; swept: boolean };
  private footTake = 0;
  private wetRequested = false;
  get activeVoices() { return this.voices.size; }
  async unlock() {
    if (this.disposed) return;
    if (!this.context) {
      const Context = globalThis.AudioContext;
      if (!Context) return;
      const c = this.context = new Context();
      this.master = c.createGain(); this.master.gain.value = 0;
      this.compressor = c.createDynamicsCompressor();
      this.compressor.threshold.value = -18; this.compressor.ratio.value = 6;
      this.master.connect(this.compressor).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for(const [key,request] of this.sampleBytes)void request.then(bytes=>bytes?c.decodeAudioData(bytes):null).then(buffer=>{if(buffer&&!this.disposed)this.samples.set(key,buffer);}).catch(()=>{});
      void this.loadRecordings(c);
    }
    this.paused = false;
    await this.context.resume();
    if (!this.paused && !this.disposed) this.setVolume(this.gain);
  }
  // Browser decodes only after a user gesture. Never delay unlock on network or a codec.
  private async loadRecordings(context: AudioContext) {
    await Promise.all(Object.entries({...STREET_AUDIO_FILES, ...CITY_MIX_AUDIO_FILES}).map(async ([key,url]) => {
      try {
        const response = await fetch(url, { signal: this.sampleAbort.signal });
        if (!response.ok) return;
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        if (!this.disposed && context === this.context) this.recordings.set(key, buffer);
      } catch { /* use existing synthesised fallback; no third-party runtime request */ }
    }));
  }
  setVolume(value: number) {
    this.gain = Number.isFinite(value) ? clamp(value, 0, 1) : 0;
    const c = this.context;
    if (c && this.master) {
      this.master.gain.cancelScheduledValues(c.currentTime);
      this.master.gain.setTargetAtTime(this.paused ? 0 : this.gain * .55, c.currentTime, .025);
    }
    if (!this.gain) { this.stopVoices(); this.silenceLoops(); this.resetTimeline(); }
  }
  setListener(position: SoundPoint, yaw: number) { this.listener = { ...position }; this.yaw = yaw; }
  spatial(at?: SoundPoint) {
    if (!at) return { gain: 1, pan: 0, delay: 0 };
    const dx = at.x - this.listener.x, dz = at.z - this.listener.z;
    // Planar city effects have no vertical coordinate. Assuming sea level
    // makes even a nearby door sound distant in an elevated district.
    const dy = at.y == null || this.listener.y == null ? 0 : at.y - this.listener.y;
    const distance = Math.hypot(dx, dz, dy);
    if (!Number.isFinite(distance)) return { gain: 0, pan: 0, delay: 0 };
    return { gain: distance > 300 ? 0 : 1 / (1 + distance * .065),
      pan: clamp((dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / Math.max(12, distance), -1, 1),
      delay: Math.min(.8, distance / 343) };
  }
  private hasRoom(gain: number) {
    // Leave space for steps, local actions and UI when a distant crowd
    // queues many delayed transients on the same animation frame.
    return gain > 0 && this.voices.size < this.maxVoices - (gain < .4 ? 4 : 0);
  }
  private play(duration: number, frequency: number, volume: number, at?: SoundPoint,
    tone = false, end = frequency, type: BiquadFilterType = 'lowpass', offset = 0, attack = .006) {
    const c = this.context, space = this.spatial(at);
    if (!c || !this.master || !this.noise || this.paused || this.disposed || !this.gain || c.state !== 'running' || !this.hasRoom(space.gain)) return;
    const source = tone ? c.createOscillator() : c.createBufferSource();
    const filter = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner();
    const now = c.currentTime + space.delay + offset;
    if (tone) {
      const oscillator = source as OscillatorNode;
      oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, end), now + duration);
    } else (source as AudioBufferSourceNode).buffer = this.noise;
    filter.type = type; filter.frequency.value = tone ? 16000 : frequency;
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(.0001, volume * space.gain), now + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    pan.pan.value = space.pan;
    source.connect(filter).connect(gain).connect(pan).connect(this.master);
    const voice: Voice = { source, nodes: [source, filter, gain, pan], clean: () => {} };
    voice.clean = () => { if (!this.voices.delete(voice)) return; voice.nodes.forEach(n => n.disconnect()); };
    source.onended = voice.clean; this.voices.add(voice);
    source.start(now); source.stop(now + duration + .015);
  }
  /** Only the Career sky supplies strike IDs. Delay the roll on simulation
   * time, so a pause never leaves a real-time timer or held audio voices. */
  weatherThunder(now:number, weather:AmbientWeather|undefined, sheltered:boolean) {
    if (now<this.thunderClock || weather?.strike==null) {
      this.lastStrike=undefined;
      this.thunder=undefined;
    }
    this.thunderClock=now;
    if (weather?.strike==null) return;
    const audible=this.gain>0&&!this.paused&&!this.disposed&&this.context?.state==='running';
    if (!audible) this.thunder=undefined;
    if ((weather.flash??0)>.01 && this.lastStrike!==weather.strike) {
      this.lastStrike=weather.strike;
      if (audible) {
        const strength=clamp(weather.storm??0,0,1);
        // Distance proxy for the decorative sky, roughly 400–1150 m.
        this.thunder={at:now+(1150-750*strength)/343,bearing:weather.bearing??0,strength};
      }
    }
    const cue=this.thunder;
    if (!cue || now<cue.at) return;
    this.thunder=undefined;
    if (now-cue.at>.32 || this.voices.size>this.maxVoices-6) return;
    // Pan at arrival so a head turn during the delay follows the visible bolt.
    const at={x:this.listener.x+9*Math.cos(cue.bearing),z:this.listener.z+9*Math.sin(cue.bearing)};
    const level=(.19+.3*cue.strength)*(sheltered ? .52 : 1);
    this.play(.77,sheltered?245:470,level,at,false,0,'lowpass',0,.038);
    this.play(1.95,165,level*1.18,at,false,0,'lowpass',.17,.23);
  }
  burst(duration: number, frequency: number, volume: number, type: BiquadFilterType = 'lowpass', at?: SoundPoint) { this.play(duration, frequency, volume, at, false, frequency, type); }
  tone(frequency: number, duration: number, volume: number, end = frequency, at?: SoundPoint) { this.play(duration, frequency, volume, at, true, end); }
  private playBuffer(buffer: AudioBuffer, at?: SoundPoint, level = 1, cutoff = 18000, slice?: { start: number; duration: number }, placement: Placement = {}) {
    const c = this.context, space = this.spatial(at);
    if (!c || !this.master || this.paused || this.disposed || !this.gain ||
      c.state !== 'running' || !this.hasRoom(space.gain)) return false;
    const source = c.createBufferSource(), gain = c.createGain(), pan = c.createStereoPanner(), filter = c.createBiquadFilter();
    const {rate = 1, offset = 0, group} = placement;
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const when = c.currentTime + space.delay + offset;
    if (slice) {
      // Clips can end in the middle of a sample. Fade at the actual
      // playback time so short takes never click or bleed into the next.
      const end = when + slice.duration / rate;
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(level * space.gain, when + .002);
      gain.gain.setValueAtTime(level * space.gain, end - .018);
      gain.gain.linearRampToValueAtTime(0, end);
    } else gain.gain.value = level * space.gain;
    pan.pan.value = placement.pan ?? space.pan;
    if (placement.endPan != null) {
      pan.pan.setValueAtTime(pan.pan.value,when);
      pan.pan.linearRampToValueAtTime(placement.endPan,when+.86*(slice?.duration ?? buffer.duration)/rate);
    }
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(cutoff, c.sampleRate / 2);
    source.connect(filter).connect(gain).connect(pan).connect(this.master);
    const voice: Voice = {source,group,gain,nodes:[source,filter,gain,pan],clean:()=>{}};
    voice.clean=()=>{if(!this.voices.delete(voice))return;voice.nodes.forEach(n=>n.disconnect());};
    source.onended = voice.clean;
    this.voices.add(voice);
    if (slice) source.start(when, slice.start, slice.duration);
    else source.start(when);
    return true;
  }
  // Only the bundled fictional dialogue bank, decoded on the existing
  // unlocked game audio context. No microphone, TTS API or autoplay unlock.
  async prepareCivicDialogue(url:string,duration:number,sha256:string,signal:AbortSignal):Promise<boolean>{
    const c=this.context;
    if(!(civicDialogueUrl(url)||civicChorusUrl(url))||!c||!this.civicDialogueReady||signal.aborted||
       !Number.isFinite(duration)||duration<=0||duration>12||!/^([a-f0-9]{64})$/.test(sha256)||!globalThis.crypto?.subtle)return false;
    const existing=this.dialogueRecordings.get(url);
    if(existing?.sha256===sha256)return Math.abs(existing.buffer.duration-duration)<.025;
    if(existing)this.dialogueRecordings.delete(url);
    try{
      const response=await fetch(url,{credentials:'same-origin',signal});
      if(!response.ok||Number(response.headers.get('content-length')||0)>600000)return false;
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength>600000||signal.aborted)return false;
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
      if(digest!==sha256||signal.aborted)return false;
      const buffer=await c.decodeAudioData(bytes);
      if(signal.aborted||c!==this.context||this.disposed||Math.abs(buffer.duration-duration)>.025)return false;
      // Bound the decoded memory budget to one modest set of short clips.
      if(this.dialogueRecordings.size>=24)this.dialogueRecordings.delete(this.dialogueRecordings.keys().next().value!);
      this.dialogueRecordings.set(url,{buffer,sha256});
      return true;
    }catch{return false;}
  }
  playCivicDialogue(url:string,at:SoundPoint,level=.9,megaphone=false):CivicDialoguePlayback|null{
    const c=this.context,buffer=this.dialogueRecordings.get(url)?.buffer;
    if(!(civicDialogueUrl(url)||civicChorusUrl(url))||!c||!buffer||!this.master||!this.civicDialogueReady||
       this.voices.size>=this.maxVoices-2)return null;
    const space=this.spatial(at);
    if(space.gain<=0)return null;
    const source=c.createBufferSource(),gain=c.createGain(),pan=c.createStereoPanner();
    source.buffer=buffer;gain.gain.value=clamp(level,0,1)*space.gain;pan.pan.value=space.pan;
    const nodes:AudioNode[]=[source,gain,pan]
    if(megaphone){
      // Fictional megaphone coloration on a pre-recorded verbal safety
      // announcement; keep dialogue intelligible and bounded by master gain.
      const high=c.createBiquadFilter(),low=c.createBiquadFilter()
      high.type='highpass';high.frequency.value=360;high.Q.value=.7
      low.type='lowpass';low.frequency.value=3100;low.Q.value=.7
      source.connect(high).connect(low).connect(gain);nodes.push(high,low)
    }else source.connect(gain)
    gain.connect(pan).connect(this.master);
    let ended=false;
    const start=c.currentTime+.015+Math.min(.03,space.delay);
    const voice:Voice={source,gain,nodes,clean:()=>{}};
    voice.clean=()=>{ended=true;if(!this.voices.delete(voice))return;for(const node of voice.nodes)node.disconnect();};
    source.onended=voice.clean;this.voices.add(voice);source.start(start);
    return {duration:buffer.duration,get currentTime(){return clamp(c.currentTime-start,0,buffer.duration);},
      get paused(){return ended||c.state!=='running'||c.currentTime<start;},get ended(){return ended||c.currentTime>=start+buffer.duration;},
      stop(){if(!ended){try{source.stop();}catch{}voice.clean();}}};
  }
  private sample(key: string, at?: SoundPoint) {
    const buffer = this.samples.get(key);
    return buffer ? this.playBuffer(buffer,at) : false;
  }
  foley(key: string, at?: SoundPoint, level = .75, placement?: Placement) {
    const c = this.context, space = this.spatial(at);
    if (!c || this.paused || this.disposed || !this.gain || c.state !== 'running' ||
      !this.hasRoom(space.gain)) return;
    const take = this.foleySequence.get(key) || 0;
    const clip = recordedStreetClip(key, take);
    const recorded = clip && this.recordings.get(clip.bank);
    const cutoff = at ? 900 + 11000 * Math.pow(space.gain, 1.45) : 13500;
    if (recorded && clip && clip.start + clip.duration <= recorded.duration + .001 &&
      this.playBuffer(recorded, at, level * clip.gain, Math.min(clip.cutoff ?? cutoff, cutoff), clip, placement)) {
      this.foleySequence.set(key, take + 1);
      return;
    }
    const id = key + ':' + (take % FOLEY_VARIANTS);
    let buffer = this.foleyBuffers.get(id);
    if (!buffer) {
      const pcm = synthesizeFoley(key === 'door-close' ? 'door' : key, take);
      if (!pcm) return;
      buffer = c.createBuffer(1, pcm.length, FOLEY_SAMPLE_RATE);
      buffer.copyToChannel(pcm, 0);
      this.foleyBuffers.set(id, buffer);
    }
    if (this.playBuffer(buffer, at, level, cutoff, undefined, placement)) this.foleySequence.set(key, take + 1);
  }
  // The optional bank only replaces tails, so the main cue never waits
  // for a fetch or gains extra voices. A late decode cannot replay a cue.
  private async loadVariations(context: AudioContext) {
    this.requestedVariations = true;
    const network = (globalThis.navigator as {connection?:{saveData?:boolean}} | undefined)?.connection;
    if (network?.saveData) return;
    try {
      const response = await fetch('/assets/tirana-street-audio/v3/contact-variations.mp3',
        {signal:this.sampleAbort.signal});
      if (!response.ok || this.disposed) return;
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      if (!this.disposed && context === this.context && buffer.duration >= 3.19)
        this.recordings.set('contact-variations',buffer);
    } catch { /* Continue using the base contact bank. */ }
  }
  private surfaceTail(kind: string, at: EventPoint | undefined, layer: GameAudioLayer, level: number) {
    if (kind !== 'hit' && kind !== 'fracture') return false;
    const family = kind === 'fracture' ? 2 : at?.hitKind === 'vehicle' ? 1 : 0;
    const bank = this.recordings.get('contact-variations');
    if (!bank) {
      if (this.context && !this.requestedVariations) void this.loadVariations(this.context);
      return false;
    }
    const key = 'surface:' + family, take = this.foleySequence.get(key) ?? 0;
    const start = (family * 3 + take % 3) * .36;
    const cutoff = Math.min(layer.cutoff ?? 13000, 1350 + 11000 * Math.pow(this.spatial(at).gain,1.3));
    if (!this.playBuffer(bank,at,level,cutoff,{start,duration: Math.min(.31,layer.duration ?? .31)},
      {offset:layer.offset,rate:layer.rate})) return false;
    this.foleySequence.set(key,take+1);
    return true;
  }
  playAction(cue: string, level: number, at?: SoundPoint, layer?: Omit<GameAudioLayer,'cue'|'level'>, group?: VoiceGroup) {
    const buffer = this.recordings.get('game-cues');
    // Distinct surface takes sharing a clip advance independently.
    const key = 'action-bank:' + cue + ':' + (layer?.cutoff ?? ''), take = this.foleySequence.get(key) || 0;
    const slice = cityMixClip(cue,take);
    if (!buffer || !slice || slice.start + slice.duration > buffer.duration + .001) return false;
    const cutoff = at ? 1350 + 11000 * Math.pow(this.spatial(at).gain,1.3) : 13000;
    const clip = layer?.duration ? {...slice, duration: Math.min(slice.duration, layer.duration)} : slice;
    const rate = layer ? (layer.rate ?? 1) * takeRates[take % takeRates.length] : 1;
    if (!this.playBuffer(buffer,at,level,Math.min(cutoff,layer?.cutoff ?? cutoff),clip,{offset:layer?.offset,rate,group})) return false;
    this.foleySequence.set(key, take+1);
    return true;
  }
  private lastMetalFoley = -Infinity;
  private release(group: VoiceGroup) {
    const now = this.context?.currentTime ?? 0;
    for (const voice of this.voices) {
      if (voice.group !== group || !voice.gain) continue;
      voice.group = undefined;
      const level = voice.gain.gain;
      if (level.cancelAndHoldAtTime) level.cancelAndHoldAtTime(now);
      else level.cancelScheduledValues(now);
      level.setTargetAtTime(0,now,.003);
      voice.source.stop(now+.016);
    }
  }
  resetTimeline() {
    this.thunder=undefined;
    this.recent.length = 0;
    this.lastMetalFoley = -Infinity;
    this.progress = undefined;
    this.footTake = 0;
    this.release('progress');
    this.release('step');
  }
  // The existing local street-art bank starts with two isolated water
  // recordings. Load it only on wet ground, never on every boot or step.
  async prepareWetTerrain() {
    const context = this.context;
    if (!context || this.paused || this.disposed || !this.gain || this.wetRequested) return;
    this.wetRequested = true;
    const {signal} = this.sampleAbort;
    try {
      const response = await fetch(WATER_FOLEY,{signal});
      if (!response.ok || signal.aborted) return;
      const bank = await context.decodeAudioData(await response.arrayBuffer());
      if (!signal.aborted && this.context === context && bank.duration >= 1.34)
        this.recordings.set('water',bank);
    } catch { /* Keep the original stone and grain recordings on failure. */ }
  }
  // One shared L/R sequence follows Turi across surface changes. Decode
  // misses stay silent rather than injecting noise or banking a late event.
  private shoe(key: string, level: number, offset = 0) {
    const take = this.footTake;
    const clip = recordedStreetClip(key,take);
    const bank = clip && this.recordings.get(clip.bank);
    if (!clip || !bank || clip.start + clip.duration > bank.duration + .001) return false;
    const pan = take % 2 ? .13 : -.13;
    if (!this.playBuffer(bank,undefined,level*clip.gain,clip.cutoff ?? 13500,clip,
      {group:'step',pan,offset})) return false;
    this.footTake = (take + 1) % 6;
    return true;
  }
  footfall(key: string, level: number) {
    const take = this.footTake;
    if (!this.shoe(key,level) || this.voices.size >= this.maxVoices - 4) return;
    const wet = key === 'step-wet';
    const pan = take % 2 ? .19 : -.19;
    const placement: Placement = {group:'step',offset:.028,pan,endPan:pan*1.55};
    if (wet) {
      if (!this.wetRequested) void this.prepareWetTerrain();
      const water = this.recordings.get('water');
      if (water) {
        this.playBuffer(water,undefined,.53*level,9500,wetSole(take),placement);
        return;
      }
    }
    // The tail of a different take from the same foot contains sole
    // friction. Omit the heel transient to keep a single audible contact.
    const grain = this.recordings.get(key === 'step-paved' ? 'stone' : 'sand');
    const start = ((take+2)%6)*.6+.155;
    if (grain && start+.17 <= grain.duration)
      this.playBuffer(grain,undefined,level*(key === 'step-soft' ? .33 : .22),8700,
        {start,duration:.17},placement);
  }
  landing(key: string, speed: number) {
    if (this.paused || this.disposed || !this.gain) return;
    this.release('step');
    const first = this.footTake;
    this.footfall(key,.98);
    // At rest the other boot settles in quick succession. On a running
    // landing it belongs to the next stride, not a second landing sound.
    if (first !== this.footTake && speed < 2 && this.voices.size < this.maxVoices - 4)
      this.shoe(key,.59,.067);
  }
  lift() {
    this.release('step');
    this.playAction('motion-cloth',.55,undefined,undefined,'step');
  }
  private actionMarker(ready: boolean) {
    const bank = this.recordings.get('game-cues');
    const clip = cityMixClip(ready ? 'action-latch' : 'action-click');
    const pan = ready ? .11 : -.11;
    if (bank && clip && clip.start + .19 <= bank.duration) {
      // The original gesture is audible once. The quieter layer is actual
      // fabric motion, not another copy of the click or a UI tone.
      this.playBuffer(bank,undefined,ready ? .32 : .56,8200,{start:clip.start,duration:.19},
        {group:'progress',pan});
      if (this.voices.size < this.maxVoices - 4)
        this.playAction('motion-cloth',.25,undefined,
          {duration:.2,offset:.018,cutoff:6300},'progress');
      return;
    }
    // Maintain the existing accessible timing cue on clients without MP3.
    this.foley(ready ? 'ui-ready' : 'ui-open',undefined,ready ? .43 : .36,{group:'progress',pan});
  }
  private actionSweep() {
    const bank = this.recordings.get('game-cues'), clip = cityMixClip('motion-cloth');
    const placement: Placement = {pan:-.32,endPan:.32,group:'progress'};
    if (bank && clip && clip.start + .24 <= bank.duration)
      this.playBuffer(bank,undefined,.52,8200,{start:clip.start,duration:.24},placement);
    else this.foley('ui-sweep',undefined,.38,placement);
  }
  // A presentation clock only. No timer predicts a successful completion:
  // the simulation must send its actual ready marker for the current run.
  actionProgress(now: number, until: number, start?: number, finish?: number) {
    if (this.paused || this.disposed || !this.gain) return;
    const progress = this.progress;
    if (progress && (now < progress.start || until !== progress.until || now >= progress.until)) {
      this.release('progress');
      this.progress = undefined;
      if (finish != null && finish >= progress.until - 1e-6 && finish <= now &&
        now-finish <= .16 && !(until > now)) this.actionMarker(true);
    }
    if (!this.progress && start != null && start <= now && until > now && Number.isFinite(until)) {
      this.release('progress');
      this.progress = { start, until, swept:false };
      // A delayed frame may already be at the midpoint. Do not replay an
      // opening cue over the transition when catching up.
      if (now-start <= .16) this.actionMarker(false);
    }
    const current = this.progress;
    if (!current || current.swept || now-current.start < (current.until-current.start)*.5) return;
    current.swept = true;
    if (current.until-now >= .24 && now-current.start >= .2 && this.voices.size < this.maxVoices - 4) {
      this.actionSweep();
    }
  }
  private repeated(group: string, point: EventPoint, now: number) {
    // One world event may have several visual markers. Compare simulation
    // times so distinct cues in a slow render frame still play separately.
    const {x,y,z,owner} = point;
    const time = point.at ?? now;
    for (const cue of this.recent) {
      if (cue.group !== group || cue.owner !== owner || time < cue.time || time - cue.time >= .045) continue;
      if ((x-cue.x)**2 + (z-cue.z)**2 + ((y ?? 0)-(cue.y ?? 0))**2 < 1) return true;
    }
    if (this.recent.length >= this.maxVoices) this.recent.shift();
    this.recent.push({group,owner,time,x,y,z});
    return false;
  }
  event(kind: string, at?: EventPoint, ownAction = false) {
    if (!this.context || this.context.state !== 'running' || !this.gain || this.paused || this.disposed) return;
    const now = this.context.currentTime;
    const space = this.spatial(at);
    if (!this.hasRoom(space.gain)) return;
    const nearMetal = ownAction && now - this.lastMetalFoley >= .12;
    const mix = gameAudioLayers(kind, at?.hitKind, nearMetal);
    const primary = mix.at(0);
    if (kind === 'hit' && !primary) return;
    if (at && (primary || kind === 'crash')) {
      const group = kind === 'hit' ? 'hit:' + at.hitKind : primary?.cue ?? kind;
      if (this.repeated(group,at,now)) return;
    }
    if (primary && this.playAction(primary.cue,primary.level,at,primary)) {
      const detail = mix[1];
      if (detail && space.gain > .25 && this.voices.size < this.maxVoices - 4) {
        const presence = clamp((space.gain - .25) * 2, 0, 1);
        const level = detail.level * presence;
        if (!this.surfaceTail(kind,at,detail,level) && this.playAction(detail.cue,level,at,detail)
            && kind === 'shot') this.lastMetalFoley = now;
      }
      return;
    }
    if (kind === 'hit' && primary) {
      this.burst(primary.duration ?? .14,primary.cutoff ?? 2400,primary.level,'lowpass',at);
      return;
    }
    const action = !primary && worldCityCue(kind,at?.hitKind);
    if (action && this.playAction(action.cue,action.level,at)) return;
    // A gesture itself only moves fabric and air. Use the existing separate
    // contact marker to trigger a recorded impact when one actually occurs.
    if (kind === 'punch' || kind === 'kick') {
      const kick = kind === 'kick';
      this.playAction('motion-cloth',.46,at);
      if (this.voices.size < this.maxVoices - 4)
        this.playAction('motion-swish',kick ? .23 : .19,at,
          {duration:.18,offset:kick ? .15 : .052,rate:kick ? .92 : 1.06});
      return;
    }
    if (kind === 'melee-hit' || kind === 'block') {
      this.playAction('action-pop',kind === 'block' ? .32 : .49,at,
        {duration:.24,cutoff:kind === 'block' ? 1800 : 3500});
      return;
    }
    if (kind === 'land' && !at) { this.landing('step-paved',0); return; }
    if (kind === 'vehicle-disabled') { this.foley('crash-light',at,.33); return; }
    if(kind==='pepper-spray'){this.burst(.85,1600,.14,'bandpass',at);return;}
    const foley = kind === 'door-close' || kind === 'ignition' ? kind : streetFoleyKey(kind, at?.severity);
    if (foley) {
      const severity = Number.isFinite(at?.severity) ? clamp(at!.severity!,0,40) : 19;
      this.foley(foley, at, kind === 'crash' ? .42 + .5 * severity / 40 : kind === 'step' ? .48 : .72);
      return;
    }
    if (kind === 'shot') { this.burst(.12, 2200, .33, 'lowpass', at); this.tone(135, .12, .2, 42, at); }
    else if (kind === 'missile' || kind === 'launch') { if(!this.sample('launch',at)){this.burst(.7, 1100, .45, 'bandpass', at); this.tone(160, .32, .2, 55, at);} }
    else if (['blast', 'explosion', 'vehicle-explosion'].includes(kind)) {
      if(this.sample('impact',at))return;
      this.burst(1.2, 430, .65, 'lowpass', at); this.tone(85, .65, .45, 24, at);
      this.play(.8, 1500, .18, at, false, 1500, 'lowpass', .16);
    } else if (kind === 'fracture') { this.burst(.55, 1900, .33, 'bandpass', at); this.play(1.25, 450, .3, at, false, 450, 'lowpass', .12); }
    else if (kind === 'ignite' || kind === 'fire') this.burst(.7, 700, .19, 'lowpass', at);
    else if (kind === 'reload') this.foley('ui-open',undefined,.36,{group:'progress'});
    else if (['purchase', 'loot', 'objective'].includes(kind)) this.tone(660, .22, .1, 990);
  }
  loop(name: string, frequency: number, volume: number, cutoff = 500, type: OscillatorType = 'sawtooth', pan = 0) {
    const c = this.context;
    if (!c || !this.master || this.paused || this.disposed || !this.gain) return;
    let loop = this.loops.get(name);
    if (!loop) {
      if (volume <= 0 || this.loops.size + this.motorLoops.length >= 6) return;
      loop = { source: c.createOscillator(), gain: c.createGain(), filter: c.createBiquadFilter(), pan: c.createStereoPanner() };
      loop.source.type = type; loop.gain.gain.value = 0; loop.filter.type = 'lowpass';
      loop.source.connect(loop.filter).connect(loop.gain).connect(loop.pan).connect(this.master); loop.source.start(); this.loops.set(name, loop);
    }
    const now = c.currentTime;
    if (loop.source.type !== type) loop.source.type = type;
    loop.pan.pan.setTargetAtTime(clamp(pan, -1, 1), now, .08);
    loop.source.frequency.setTargetAtTime(Math.max(12, frequency), now, .12);
    loop.filter.frequency.setTargetAtTime(cutoff, now, .12);
    loop.gain.gain.setTargetAtTime(clamp(volume, 0, .2), now, .12);
  }
  private retireLayer(layer: Ambience, now: number) {
    // A rapid series of state flips cannot leave unbounded retiring voices.
    if(this.fadingAmbience.size >= 4) {
      const oldest=this.fadingAmbience.values().next().value;
      if(oldest){
        this.fadingAmbience.delete(oldest);
        oldest.source.onended=null;
        try { oldest.source.stop(); } catch { /* already ended */ }
        oldest.source.disconnect(); oldest.gain.disconnect(); oldest.filter.disconnect();
      }
    }
    this.fadingAmbience.add(layer);
    layer.gain.gain.setTargetAtTime(0,now,.025);
    layer.source.onended = () => {
      this.fadingAmbience.delete(layer);
      layer.source.disconnect(); layer.gain.disconnect(); layer.filter.disconnect();
    };
    layer.source.stop(now+.12);
  }
  private discardOscillator(key: string) {
    const l=this.loops.get(key);
    if(!l) return;
    this.loops.delete(key);
    l.source.stop(); l.source.disconnect(); l.filter.disconnect(); l.gain.disconnect(); l.pan.disconnect();
  }
  /** Reuses the two motor voice slots. Invalid or missing assets retain existing synthesis. */
  recordedMotor(mix: MotorMix | null) {
    const c=this.context;
    if (!c || !this.master || this.paused || this.disposed || !this.gain || c.state!=='running') return false;
    if (!mix) {
      for(const layer of this.motorLoops) this.retireLayer(layer,c.currentTime);
      this.motorLoops=[];
      return false;
    }
    if (!this.motorLoops.length) {
      const idle=this.recordings.get('motor-idle'), drive=this.recordings.get('motor-drive');
      if (!idle || !drive || idle.duration < .20 || drive.duration < .20) return false;
      const previous = Number(this.loops.has('car'))+Number(this.loops.has('car-body'));
      if (this.loops.size-previous >= 5) return false;
      this.discardOscillator('car'); this.discardOscillator('car-body');
      for(const buffer of [idle,drive]) {
        const source=c.createBufferSource(), gain=c.createGain(), filter=c.createBiquadFilter();
        source.buffer=buffer;source.loop=true;gain.gain.value=0;filter.type='lowpass';
        source.connect(filter).connect(gain).connect(this.master);
        source.start(c.currentTime);
        this.motorLoops.push({source,gain,filter,recorded:true});
      }
    }
    const now=c.currentTime, params=[mix.idle,mix.drive];
    this.motorLoops.forEach(({source,gain,filter},i)=>{
      const p=params[i];
      source.playbackRate.setTargetAtTime(clamp(p.rate,.70,1.45),now,.13);
      gain.gain.setTargetAtTime(clamp(p.gain,0,.20),now,.13);
      filter.frequency.setTargetAtTime(clamp(p.cutoff,380,2000),now,.13);
    });
    return true;
  }
  /** Three bounded, reusable environment buses, separate from transient voices. */
  ambience(name: BedName, volume: number, cutoff: number) {
    const c = this.context;
    if (!c || !this.master || !this.noise || this.paused || this.disposed || !this.gain || c.state !== 'running') return;
    const decoded = name === 'city' ? this.recordings.get('traffic') : undefined;
    let loop = this.ambienceLoops.get(name);
    if (loop && decoded && !loop.recorded && volume > 0) {
      const oldLoop = loop, now = c.currentTime;
      this.retireLayer(oldLoop,now);
      this.ambienceLoops.delete(name);
      loop = undefined;
    }
    if (!loop) {
      if (volume <= 0) return;
      loop = { source: c.createBufferSource(), gain: c.createGain(), filter: c.createBiquadFilter(), recorded: !!decoded };
      let buffer = decoded;
      if (!buffer) {
        const pcm = synthesizeStreetBed(name);
        if (!pcm) return;
        buffer = c.createBuffer(1, pcm.length, AMBIENCE_SAMPLE_RATE);
        buffer.copyToChannel(pcm, 0);
      }
      loop.source.buffer = buffer; loop.source.loop = true;
      loop.filter.type = 'lowpass';
      loop.gain.gain.value = 0;
      loop.source.connect(loop.filter).connect(loop.gain).connect(this.master);
      loop.source.start(c.currentTime, name === 'river' ? .71 : 0);
      this.ambienceLoops.set(name, loop);
    }
    const now = c.currentTime;
    loop.filter.frequency.setTargetAtTime(clamp(cutoff, 100, 2500), now, .23);
    loop.gain.gain.setTargetAtTime(clamp(volume * (loop.recorded ? 1.7 : 1), 0, loop.recorded ? .13 : .10), now, .23);
  }
  silenceLoops() {
    const now = this.context?.currentTime ?? 0;
    const silence = (layer: Ambience | Loop) => {
      layer.gain.gain.cancelScheduledValues(now);
      layer.gain.gain.setValueAtTime(0,now);
    };
    this.loops.forEach(silence);
    this.ambienceLoops.forEach(silence);
    this.motorLoops.forEach(silence);
    this.fadingAmbience.forEach(silence);
  }
  private stopVoices() { for (const v of [...this.voices]) { try { v.source.stop(); } catch {} v.clean(); } }
  suspend() {
    if(this.paused)return;
    this.resetTimeline();
    this.paused = true; this.stopVoices(); this.silenceLoops();
    this.setVolume(this.gain);
    void this.context?.suspend().catch(() => {});
  }
  dispose() {
    if (this.disposed) return;
    this.suspend(); this.disposed = true;
    this.sampleAbort.abort();this.recordings.clear();this.dialogueRecordings.clear();this.samples.clear();this.sampleBytes.clear();this.foleyBuffers.clear();this.foleySequence.clear();
    this.loops.forEach(l => { l.source.stop(); l.source.disconnect(); l.filter.disconnect(); l.gain.disconnect(); l.pan.disconnect(); });
    this.ambienceLoops.forEach(l => { l.source.stop(); l.source.disconnect(); l.filter.disconnect(); l.gain.disconnect(); });
    this.ambienceLoops.clear();
    this.motorLoops.forEach(l => { l.source.stop(); l.source.disconnect(); l.filter.disconnect(); l.gain.disconnect(); });
    this.motorLoops=[];
    this.fadingAmbience.forEach(l => { l.source.onended=null; try{l.source.stop();}catch{} l.source.disconnect(); l.filter.disconnect(); l.gain.disconnect(); });
    this.fadingAmbience.clear();
    this.loops.clear(); this.master?.disconnect(); this.compressor?.disconnect();
    void this.context?.close().catch(() => {}); this.context = null; this.master = null; this.noise = null;
  }
}
