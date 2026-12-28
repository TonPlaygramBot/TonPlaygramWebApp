import type { Frame } from './renderer';
import type { Racer } from './simulation.mjs';
import { kartArcadeCueFrame, type CueFrame } from './kartSoundMix.mjs';
import { driveMix, motorWave, rivalMix, wetTyreMix, type Motor } from './kartDriveAudio';

const masterLevel = .69;
const maxEffects = 12;

// Only the two nearest rivals get a voice. Keeping the ID attached to the
// voice prevents a stereo swap when the two pass at equal distance.
function closest(racers: Racer[], player: Racer) {
  let first: Racer | undefined, second: Racer | undefined;
  let a = 38 * 38, b = a;
  for (const r of racers) {
    if (r === player || r.disconnected || r.retired || r.finished) continue;
    const height = (r.groundY || 0) + (r.jumpHeight || 0) - (player.groundY || 0) - (player.jumpHeight || 0);
    const d = (r.x - player.x) ** 2 + (r.z - player.z) ** 2 + height ** 2;
    if (d < a) {
      second = first; b = a;
      first = r; a = d;
    } else if (d < b) {
      second = r; b = d;
    }
  }
  return [first, second];
}

function buildRig(c: AudioContext, muted: boolean) {
  const master = c.createGain();
  master.gain.value = muted ? 0 : masterLevel;
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -16;
  limiter.knee.value = 18;
  limiter.ratio.value = 5;
  master.connect(limiter);
  limiter.connect(c.destination);

  const gains: GainNode[] = [];
  const loops: AudioScheduledSourceNode[] = [];
  const output = (node: AudioNode, pan?: StereoPannerNode) => {
    const gain = c.createGain();
    gain.gain.value = 0;
    node.connect(gain);
    gain.connect(pan ?? master);
    gains.push(gain);
    return gain.gain;
  };
  const tone = (hz: number, type: OscillatorType) => {
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.value = hz;
    osc.start();
    loops.push(osc);
    return osc;
  };
  const engine = tone(16, 'sine'), filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 480;
  engine.connect(filter);
  const engineLevel = output(filter);
  const vibration = c.createGain();
  vibration.gain.value = 0;
  tone(8.3, 'sine').connect(vibration);
  vibration.connect(engine.detune);
  const whine = tone(100, 'triangle'), whineLevel = output(whine);
  const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const buffer = noise.getChannelData(0);
  let seed = 7141;
  for (let i = 0; i < buffer.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    buffer[i] = seed / 2147483648 - 1;
  }
  // Independent phases and rates keep the bands from moving in unison.
  const band = (hz: number, q: number, offset: number, pan?: StereoPannerNode) => {
    const source = c.createBufferSource(), eq = c.createBiquadFilter();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = .92 + offset * .16;
    eq.type = 'bandpass';
    eq.frequency.value = hz;
    eq.Q.value = q;
    source.connect(eq);
    source.start(0, offset);
    loops.push(source);
    return {level: output(eq, pan), hz: eq.frequency, q: eq.Q};
  };
  // One panner per rival carries both the exhaust note and the air
  // displaced by an overtake. The same voices cover the entire field.
  const rivals = Array.from({length: 2}, (_, i) => {
    const osc = tone(38, 'triangle'), eq = c.createBiquadFilter();
    eq.type = 'lowpass';
    osc.connect(eq);
    const pan = c.createStereoPanner?.();
    pan?.connect(master);
    const rush = band(900, .72, i ? .68 : .26, pan);
    return {osc, level: output(eq, pan), cutoff: eq.frequency, rush, pan, id: ''};
  });
  // Wet asphalt reuses the grit band. Mono-only browsers skip panning.
  const gritPan=c.createStereoPanner?.();
  gritPan?.connect(master);
  const tire = band(1750, 2.8, 0), wind = band(380, .7, .18),
    intake = band(210, .8, .37), road = band(620, .45, .58), grit = band(1600, 1.25, .81, gritPan);

  return {master, limiter, loops, gains, noise, engine, engineLevel, filter, vibration,
    whine, whineLevel, rivals, tire, wind, intake, road, grit, gritPan};
}

type Rig = ReturnType<typeof buildRig>;

/** Local Web Audio graph, built once after a gesture. No external samples. */
export class KartAudio {
  private context: AudioContext | null = null;
  private rig: Rig | null = null;
  private family?: Motor;
  private waves = new Map<Motor, PeriodicWave>();
  private transients = new Map<AudioScheduledSourceNode, GainNode>();
  private cueFrame: CueFrame | null = null;
  private spraying = false;
  private lastShift = 0;
  private lastGear = 1;
  private lastLap = 0;
  private wasAirborne = false;
  private lastImpact = 0;
  private lastRush?: Frame['rush'];
  private lastBoost = 0;
  private lastCorner = 0;
  private wasBoosting = false;
  private lastCombatShot = 0;
  private lastExplosion = 0;
  private lastActionShot = 0;
  private lastFootstep = 0;
  muted = false;

  unlock() {
    if (!this.context) {
      try {
        const Constructor = window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.context = new Constructor();
        this.rig = buildRig(this.context, this.muted);
      } catch {
        this.destroy();
        return;
      }
    }
    if (this.context.state !== 'running') this.context.resume().catch(() => {});
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.context && this.rig) {
      if (m) this.releaseEffects();
      this.rig.master.gain.setTargetAtTime(m ? 0 : masterLevel, this.context.currentTime, .025);
    }
  }

  private setRoadNoise(level:number,hz:number,pan:number,water:number) {
    const r=this.rig!, now=this.context!.currentTime;
    r.grit.level.setTargetAtTime(level,now,water ? .009 : this.spraying ? .04 : .075);
    r.grit.hz.setTargetAtTime(hz,now,water ? .015 : .08);
    if(water || this.spraying)r.gritPan?.pan.setTargetAtTime(pan,now,water ? .012 : .045);
    this.spraying=water>0;
  }

  // Catch short crossings between HUD snapshots, on the existing noise loop.
  updateWetContact(player:Racer,depth:NonNullable<Frame['wetDepth']>) {
    if(!this.context || !this.rig || (!this.spraying && !depth[0] && !depth[1]))return;
    const wet=wetTyreMix(player,depth);
    this.setRoadNoise(wet.film+wet.splash,wet.gritHz,wet.splashPan,wet.water);
  }

  update(frame: Frame, active: boolean) {
    const c = this.context, r = this.rig;
    if (!c || !r) return;
    if (!active) {
      if (this.cueFrame) this.silence();
      return;
    }
    const now = c.currentTime;
    const player = frame.racers.find(r => r.id === frame.playerId) || frame.racers.find(r => !r.ai);
    const mix = driveMix(frame, player);
    const {running} = mix;
    if (mix.family !== this.family) {
      let wave = this.waves.get(mix.family);
      if (!wave) {
        wave = motorWave(c, mix.family);
        this.waves.set(mix.family, wave);
      }
      r.engine.setPeriodicWave(wave);
      this.family = mix.family;
    }

    // HUD snapshots are sparse. The audio clock smooths the spaces between them.
    const shifting = mix.family !== 'electric' && (frame.powertrain?.shift || 0) > 0;
    r.engine.frequency.setTargetAtTime(mix.pitch, now, shifting ? .023 : .046);
    r.engineLevel.setTargetAtTime(mix.engine, now, shifting ? .012 : .035);
    r.filter.frequency.setTargetAtTime(mix.filter, now, .065);
    r.vibration.gain.setTargetAtTime(mix.flutter, now, .09);
    r.whine.frequency.setTargetAtTime(mix.whineHz, now, .072);
    r.whineLevel.setTargetAtTime(mix.whine, now, .068);
    r.intake.level.setTargetAtTime(mix.intake, now, .045);
    r.intake.hz.setTargetAtTime(mix.intakeHz, now, .07);
    r.tire.level.setTargetAtTime(mix.tire, now, .052);
    r.tire.hz.setTargetAtTime(mix.tireHz, now, .086);
    r.tire.q.setTargetAtTime(mix.tireQ, now, .12);
    r.road.level.setTargetAtTime(mix.rolling, now, .065);
    r.road.hz.setTargetAtTime(mix.roadHz, now, .06);
    this.setRoadNoise(mix.grit,mix.gritHz,mix.splashPan,mix.water);
    r.wind.level.setTargetAtTime(mix.wind, now, .095);
    r.wind.hz.setTargetAtTime(mix.windHz, now, .12);

    const nearby = running && player ? closest(frame.racers, player) : [];
    if (nearby[0] && (nearby[0].id === r.rivals[1].id || nearby[1]?.id === r.rivals[0].id)) {
      [nearby[0], nearby[1]] = [nearby[1], nearby[0]];
    }
    r.rivals.forEach((voice, i) => {
      const n = nearby[i];
      voice.id = n?.id || '';
      if (n && player) {
        const pass = rivalMix(player, n);
        voice.pan?.pan.setTargetAtTime(pass.pan, now, .043);
        voice.osc.frequency.setTargetAtTime(pass.pitch, now, .053);
        voice.level.setTargetAtTime(pass.volume, now, .07);
        voice.cutoff.setTargetAtTime(pass.cutoff, now, .053);
        voice.rush.level.setTargetAtTime(pass.rush, now, .037);
        voice.rush.hz.setTargetAtTime(pass.rushHz, now, .06);
      } else {
        voice.level.setTargetAtTime(0, now, .08);
        voice.rush.level.setTargetAtTime(0, now, .049);
      }
    });

    // Snapshot counters also exist in online sessions. Do not replay stale
    // cues when resuming, switching tracks, or joining partway through a lap.
    const before = this.cueFrame;
    const same = before && before.track === frame.track && frame.time >= before.time;
    const live = running && same && before.countdown === 0;
    const arcade = kartArcadeCueFrame(before, frame, running && !frame.freeRoam);
    this.cueFrame = arcade.current;
    for (const cue of arcade.cues) {
      if (cue.kind === 'charge') this.beep([523, 659, 784][cue.tier - 1] ?? 523, .11, .064);
      else {
        this.beep(659, .095, .053);
        this.tone(988, .12, .045, 988, .065);
      }
    }
    if (frame.countdown > 0 && (!same || frame.countdown !== before.countdown)) {
      this.beep(440, .13);
    } else if (running && same && before.countdown > 0) {
      this.beep(880, .29);
      this.tone(1320, .24, .048, 1320, .025);
    }

    const shift = frame.powertrain?.shiftId || 0, gear = frame.powertrain?.gear || 1;
    if (live && shift > this.lastShift && mix.family !== 'electric') {
      const up = gear > this.lastGear;
      // Shape a short cut or a rev-matched blip around the current rpm.
      const exhaust = mix.pitch * 2;
      this.burst(.065, up ? .072 : .055, up ? 810 : 540);
      this.tone(up ? exhaust * 1.7 : exhaust * .63, up ? .079 : .12,
        up ? .064 : .078, up ? exhaust * .7 : exhaust * 1.14);
    }
    this.lastShift = shift;
    this.lastGear = gear;

    if (live && this.wasAirborne && !frame.airborne) {
      const impact = Math.max(0, Math.min(1, frame.landingImpact || 0));
      this.burst(.145, .068 + impact * .105, 560);
      this.tone(124, .19, .06 + impact * .105, 46);
    }
    this.wasAirborne = !!frame.airborne;
    if (live && frame.impactId > this.lastImpact) this.crash(Math.max(0, Math.min(1, frame.impact || 0)), frame.impactMaterial);
    this.lastImpact = frame.impactId;
    // A clean corner refills the tank. Reserve the acceleration rush for
    // actual boost and let the reward ring rise with the first three tiers.
    const corner = frame.cornerCue?.bonus ? frame.cornerCue.count : 0;
    const award = live && corner && corner !== this.lastCorner && frame.boostEvent > this.lastBoost;
    this.lastCorner = corner;
    if (award) {
      const note = corner === 1 ? 523 : corner === 2 ? 659 : 784;
      this.tone(note, .094, .045, note);
      this.tone(note * 1.5, .16, .034, note * 1.5, .067);
    }
    if (live && (frame.boostEvent > this.lastBoost + (award ? 1 : 0) || (mix.surge && !this.wasBoosting))) {
      this.burst(.36, .09, 1950);
      this.tone(158, .33, .063, 680);
      if (!frame.freeRoam) this.tone(784, .19, .042, 988, .085);
    } else if (live && this.wasBoosting && !mix.surge) {
      this.burst(.14, .054, 2840);
    }
    this.lastBoost = frame.boostEvent;
    this.wasBoosting = mix.surge;
    const laps = frame.telemetry?.completed || 0;
    if (live && laps > this.lastLap) {
      this.beep(784, .15, .075);
      if (frame.telemetry?.lastLap?.clean) this.tone(1046, .22, .08, 1046, .095);
    }
    this.lastLap = laps;

    const prior=this.lastRush, rush=frame.rush;
    if(live && prior && rush) {
      if(rush.shots>prior.shots){
        this.burst(.24,.095,1420);
        this.tone(250,.22,.085,65);
      }
      if(rush.blocks>prior.blocks){
        const perfect=rush.perfects>prior.perfects;
        this.tone(380,.18,.058,perfect?1270:640);
        this.burst(.12,.043,3400);
      }
      if(rush.hits>prior.hits) this.tone(960,.095,.055,720);
    }
    this.lastRush=rush;
    const combatShot = frame.combat?.shotId || 0, explosion = frame.combat?.explosionId || 0;
    if (same && combatShot > this.lastCombatShot) this.burst(.075, .075, 2600);
    if (same && explosion > this.lastExplosion) this.burst(.45, .2, 500);
    this.lastCombatShot = combatShot;
    this.lastExplosion = explosion;
    const action = frame.actionCareer, actionShot = action?.shotId || 0;
    if (same && actionShot > this.lastActionShot) this.burst(.08, .08, 2100);
    this.lastActionShot = actionShot;
    if (same && action?.mode === 'onfoot' && action.actor.speed > .4 && action.actor.jumpHeight < .05) {
      if (action.elapsed - this.lastFootstep > (action.actor.speed > 3 ? .19 : .31)) {
        this.burst(.055, .035, 350);
        this.lastFootstep = action.elapsed;
      }
    } else this.lastFootstep = action?.elapsed || 0;
  }

  silence() {
    this.lastRush=undefined;
    this.cueFrame = null;
    if (!this.context || !this.rig) return;
    const now = this.context.currentTime;
    for (const g of this.rig.gains) g.gain.setTargetAtTime(0, now, .025);
    this.releaseEffects();
  }

  private releaseEffects() {
    const now = this.context?.currentTime || 0;
    for (const [source, gain] of this.transients) {
      // Fade impacts at their current envelope value before cutting audio.
      // Also stop delayed notes that have not started yet.
      const level = gain.gain;
      if (level.cancelAndHoldAtTime) level.cancelAndHoldAtTime(now);
      else {
        const value = level.value;
        level.cancelScheduledValues?.(now);
        level.setValueAtTime(value, now);
      }
      level.linearRampToValueAtTime(0, now + .008);
      try { source.stop(now + .009); } catch {}
    }
    this.transients.clear();
  }

  private effect(c: AudioContext, source: AudioScheduledSourceNode, duration: number,
    volume: number, start: number, filter?: BiquadFilterNode) {
    const g = c.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(volume, start + .005);
    g.gain.exponentialRampToValueAtTime(.0001, start + duration);
    if (filter) { source.connect(filter); filter.connect(g); }
    else source.connect(g);
    g.connect(this.rig!.master);
    this.transients.set(source, g);
    source.onended = () => {
      this.transients.delete(source);
      source.disconnect();
      filter?.disconnect();
      g.disconnect();
    };
    source.start(start);
    source.stop(start + duration);
  }

  private burst(duration: number, volume: number, frequency: number) {
    const c = this.context;
    if (this.muted || !c || !this.rig || this.transients.size >= maxEffects) return;
    const source = c.createBufferSource(), filter = c.createBiquadFilter();
    source.buffer = this.rig.noise;
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    this.effect(c, source, duration, volume, c.currentTime, filter);
  }

  private tone(f: number, duration: number, volume: number, end: number, delay = 0) {
    const c = this.context;
    if (this.muted || !c || !this.rig || this.transients.size >= maxEffects) return;
    const osc = c.createOscillator(), at = c.currentTime + delay;
    osc.frequency.setValueAtTime(f, at);
    if (end !== f) osc.frequency.exponentialRampToValueAtTime(end, at + duration);
    this.effect(c, osc, duration, volume, at);
  }

  private crash(strength: number, material: Frame['impactMaterial'] = 'kart') {
    if (material === 'water') { this.burst(.48, .14 + strength * .2, 850); return; }
    const frequency = material === 'metal' ? 2600 : material === 'tree' || material === 'wood' ? 380 : 950;
    this.burst(.12 + strength * .24, .12 + strength * .25, frequency + strength * 700);
    this.tone(material === 'metal' ? 180 + strength * 160 : 105 + strength * 45,
      material === 'metal' ? .18 : .13, .12, material === 'metal' ? 158 : 53);
  }

  beep(f = 550, d = .13, volume = .12) {
    this.tone(f, d, volume, f);
  }

  destroy() {
    this.silence();
    if (this.rig) {
      for (const s of this.rig.loops) {
        try { s.stop(); } catch {}
        s.disconnect();
      }
      for (const rival of this.rig.rivals) rival.pan?.disconnect();
      this.rig.gritPan?.disconnect();
      this.rig.master.disconnect();
      this.rig.limiter.disconnect();
    }
    this.context?.close().catch(() => {});
    this.context = null;
    this.rig = null;
    this.family = undefined;
    this.waves.clear();
  }
}
