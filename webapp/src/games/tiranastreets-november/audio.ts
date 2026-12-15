import type { State, Player } from './shared/engine.mjs';
import { SceneSound } from './SceneSound';
import {citySpatialGrids} from './shared/trafficSimulation.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {cityAmbience,AMBIENCE_INTERVAL,AMBIENCE_TRAFFIC_RADIUS,type AmbientWeather} from './soloCityAmbience.mjs';
import {cityVehicleVoice, cityVehicleMix, closestAudibleResponse} from './cityVehicleAudio.mjs';
import { streetStep } from './streetFoley.mjs';
import {localCityCue, recordedMotorMix, uniqueCityCue} from './cityMixAudio.mjs';
import {hasRecordedDoor, recordedVehicleTransition} from './recordedStreetAudio.mjs';
import { pavementHeight } from './shared/streetLayout.mjs';
export class CityAudio {
  readonly sound = new SceneSound();
  private seen = 0;
  private lastReloadCue: number | undefined;
  private carDoor: { id: string; combustion: boolean } | null | undefined;

  private footstep = 0;
  private rain = 0;
  private ambienceAt = -Infinity;
  private _enabled = true;
  private _volume = 1;
  get enabled() { return this._enabled; }
  set enabled(value: boolean) { this._enabled = value; this.sync(); }
  get volume() { return this._volume; }
  set volume(value: number) { this._volume = value; this.sync(); }
  private sync() { this.sound.setVolume(this.enabled ? this.volume : 0); }
  async unlock() { await this.sound.unlock(); this.sync(); }
  update(speed: number, inCar: boolean) { this.sound.loop('car', 28 + Math.abs(speed) * 3, inCar ? .035 + Math.min(.08, Math.abs(speed) * .001) : 0, 240); }
  updateSoloVehicle(car: State['cars'][number] | undefined) {
    const {hz,gain,cutoff,kind}=cityVehicleVoice(car);
    const occupant = car && hasRecordedDoor(kind) ? { id:car.id, combustion:kind === 'combustion' } : null;
    const cue = recordedVehicleTransition(this.carDoor, occupant);
    this.carDoor = occupant;
    if (cue.close) this.sound.foley('door-close',undefined,.68);
    if (cue.ignition) this.sound.foley('ignition',undefined,.38);
    const mix = cityVehicleMix(car, kind, this.rain);
    if(!this.sound.recordedMotor(kind === 'combustion' ? recordedMotorMix(car) : null)){
      this.sound.loop('car',hz,gain,cutoff,mix.wave);
      this.sound.loop('car-body',hz*.51,gain*mix.body,Math.min(185,cutoff),'triangle');
    }
    this.sound.ambience('rolling',mix.rollGain,mix.rollCutoff);
  }
  city(state: State, p: Player, dt: number, cameraYaw = p.heading, grounded = true, eyeY = 0) {
    if (state.effectSeq < this.seen) {
      this.seen = 0; this.footstep = 0;
      this.lastReloadCue = undefined;
      this.sound.resetTimeline();
    }
    this.sound.setListener({ x: p.x, y: eyeY, z: p.z }, cameraYaw);
    for (const event of state.effects) {
      if (event.id <= this.seen) continue;
      this.seen = event.id;
      if ((event.kind === 'reload' || event.kind === 'purchase') && event.owner !== p.id) continue;
      this.sound.event(event.kind, event, event.owner === p.id);
    }
    const onFoot = !p.carId && !p.aircraftId && p.health > 0;
    const step = streetStep(this.footstep, p.speed, dt, {
      grounded, onFoot, paved: onFoot && grounded && pavementHeight(p.x,p.z) > .08, rain: this.rain
    });
    this.footstep = step.next;
    if (step.key) this.sound.foley(step.key, undefined, step.gain);
    const response = closestAudibleResponse(p, state.units);
    const siren = response ? this.sound.spatial(response.unit) : null;
    const cabin = p.carId ? .60 : 1;
    this.sound.loop('siren', 650 + Math.sin(state.elapsed * 5.5) * 175,
      siren ? .044 * siren.gain * cabin : 0, p.carId ? 1050 : 1860, 'sine', siren?.pan);
    // One reusable rotor loop follows the loudest active aircraft. A
    // distant first entry must not silence a nearer flyover.
    const h = state.helicopter, j = state.jet;
    let rotor = h?.pilot && (h.health ?? 1) > 0 ? this.sound.spatial(h) : null;
    for (const craft of state.helicopters ?? []) {
      if (craft === h || !craft.pilot || (craft.health ?? 1) <= 0) continue;
      const candidate = this.sound.spatial(craft);
      if (!rotor || candidate.gain > rotor.gain) rotor = candidate;
    }
    const jet = j?.pilot && (j.health ?? 1) > 0 ? this.sound.spatial(j) : null;
    this.sound.loop('rotor', 25, (rotor?.gain ?? 0) * (.085 + Math.sin(state.elapsed * 23) * .02), 320, 'triangle', rotor?.pan);
    this.sound.loop('turbine', 115 + Math.abs(j?.speed ?? 0) * 2, (jet?.gain ?? 0) * .075, 1800, 'sawtooth', jet?.pan);
  }
  updateSoloAmbience(state: State, p: Player, eyeY: number, weather: AmbientWeather) {
    if (state.elapsed >= this.ambienceAt && state.elapsed - this.ambienceAt < AMBIENCE_INTERVAL) return;
    this.ambienceAt = state.elapsed;
    this.rain = Number.isFinite(weather.rain) ? Math.min(1,Math.max(0,weather.rain)) : 0;
    if (!this.enabled || !this.volume) return;
    const vehicles = citySpatialGrids(state).vehicles.near(p.x, p.z, AMBIENCE_TRAFFIC_RADIUS);
    const elevation = eyeY - groundHeight(p.x, p.z);
    const mix = cityAmbience(p, weather, vehicles, p.carId, !!p.aircraftId, elevation);
    this.sound.ambience('city', mix.cityGain, mix.cityCutoff);
    this.sound.ambience('river', mix.riverGain, mix.riverCutoff);
  }
  street(kind: string, now: number) {
    const action=localCityCue(kind);
    if(action){
      if(kind==='reload-complete'){
        if(!uniqueCityCue(this.lastReloadCue,now))return;
        this.lastReloadCue=now;
      }
      if(!this.sound.playAction(action.cue,action.level)){
        if(kind==='reload-complete')this.sound.tone(185,.09,.09,120);
        else this.sound.burst(.2,1300,.08,'lowpass');
      }
      return;
    }
    if(kind==='parachute-land')kind='land';
    if(['door','punch','kick','land','block','melee-hit','loot','objective'].includes(kind))this.sound.event(kind);
  }
  cue(success = true) { this.sound.tone(success ? 660 : 220, .25, .12, success ? 990 : 110); }
  suspend() { this.lastReloadCue=undefined; this.sound.suspend(); this.footstep = 0; this.ambienceAt = -Infinity; }
  destroy() { this.sound.dispose(); }
}
