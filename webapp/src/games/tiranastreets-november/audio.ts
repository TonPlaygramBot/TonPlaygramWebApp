import type { State, Player } from './shared/engine.mjs';
import { SceneSound } from './SceneSound';
import {citySpatialGrids} from './shared/trafficSimulation.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {cityAmbience,AMBIENCE_INTERVAL,AMBIENCE_TRAFFIC_RADIUS,type AmbientWeather} from './soloCityAmbience.mjs';
import {cityVehicleVoice, cityVehicleMix, closestAudibleResponse} from './cityVehicleAudio.mjs';
import { FootstepClock } from './recordedFootsteps.mjs';
import {localCityCue, recordedMotorMix, uniqueCityCue} from './cityMixAudio.mjs';
import {hasRecordedDoor, recordedVehicleTransition} from './recordedStreetAudio.mjs';
import { recordedFootstepSurface } from './recordedFootstepSurface.mjs';
import { vehicleWeight } from './street-career/vehiclePresentation.mjs';
export class CityAudio {
  readonly sound = new SceneSound();
  private seen = 0;
  private readyMarker: number | undefined;
  private wasGrounded = false;
  private lastLift = -Infinity;
  private carDoor: { id: string; combustion: boolean } | null | undefined;

  private readonly steps = new FootstepClock();
  private landedAt?: number;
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
    const weight=vehicleWeight(car);
    const {hz,gain,cutoff,kind}=cityVehicleVoice(car,weight);
    const occupant = car && hasRecordedDoor(kind) ? { id:car.id, combustion:kind === 'combustion' } : null;
    const cue = recordedVehicleTransition(this.carDoor, occupant);
    this.carDoor = occupant;
    if (cue.close) this.sound.foley('door-close',undefined,.68);
    if (cue.ignition) this.sound.foley('ignition',undefined,.38);
    const mix = cityVehicleMix(car, kind, this.rain);
    if(!this.sound.recordedMotor(kind === 'combustion' ? recordedMotorMix(car,weight) : null)){
      this.sound.loop('car',hz,gain,cutoff,mix.wave);
      this.sound.loop('car-body',hz*.51,gain*mix.body,Math.min(185,cutoff),'triangle');
    }
    this.sound.ambience('rolling',mix.rollGain,mix.rollCutoff);
  }
  city(state: State, p: Player, dt: number, cameraYaw = p.heading, grounded = true, eyeY = 0) {
    if (state.effectSeq < this.seen) {
      this.seen = 0; this.steps.reset(); this.landedAt=undefined;
      this.readyMarker = undefined; this.wasGrounded = false; this.lastLift = -Infinity;
      this.sound.resetTimeline();
    }
    this.sound.setListener({ x: p.x, y: eyeY, z: p.z }, cameraYaw);
    let actionStart: number | undefined;
    for (const event of state.effects) {
      if (event.id <= this.seen) continue;
      this.seen = event.id;
      if ((event.kind === 'reload' || event.kind === 'purchase') && event.owner !== p.id) continue;
      if (event.kind === 'reload') { actionStart = event.at; continue; }
      this.sound.event(event.kind, event, event.owner === p.id);
    }
    const onFoot = !p.carId && !p.aircraftId && p.health > 0;
    this.sound.actionProgress(state.elapsed, onFoot ? p.reloadAt : 0,
      actionStart, onFoot ? this.readyMarker : undefined);
    this.readyMarker = undefined;
    // The tutorial reports only the first jump. Listen to the actual
    // ground transition on subsequent ones, skipping spawns and vehicles.
    if (onFoot && !grounded && this.wasGrounded && state.elapsed-this.lastLift > .3) {
      this.lastLift = state.elapsed;
      this.sound.lift();
    }
    this.wasGrounded = onFoot && grounded;
    // Substep events arrive before this final position. Resolve the surface
    // here, once per audible contact, including the first foot after a jump.
    const landed = this.landedAt != null && state.elapsed >= this.landedAt &&
      state.elapsed - this.landedAt <= .2 && grounded && onFoot;
    this.landedAt = undefined;
    if (landed) this.steps.reset();
    const gain = this.steps.step(p,state.elapsed,grounded && onFoot);
    if (landed || gain > 0) {
      const key = recordedFootstepSurface(p.x,p.z,this.rain);
      if (landed) this.sound.landing(key,Math.abs(p.speed));
      else this.sound.footfall(key,gain);
    }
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
    this.sound.weatherThunder(state.elapsed,state.mode==='solo'?weather:undefined,!!p.carId||!!p.aircraftId);
    if (state.elapsed >= this.ambienceAt && state.elapsed - this.ambienceAt < AMBIENCE_INTERVAL) return;
    this.ambienceAt = state.elapsed;
    this.rain = Number.isFinite(weather.rain) ? Math.min(1,Math.max(0,weather.rain)) : 0;
    if (!this.enabled || !this.volume) return;
    if (this.rain >= .35) void this.sound.prepareWetTerrain();
    const vehicles = citySpatialGrids(state).vehicles.near(p.x, p.z, AMBIENCE_TRAFFIC_RADIUS);
    const elevation = eyeY - groundHeight(p.x, p.z);
    const mix = cityAmbience(p, weather, vehicles, p.carId, !!p.aircraftId, elevation);
    this.sound.ambience('city', mix.cityGain, mix.cityCutoff);
    this.sound.ambience('river', mix.riverGain, mix.riverCutoff);
  }
  street(kind: string, now: number) {
    if (kind==='reload-complete') {
      // Simulation substeps arrive before the shared effect stream.
      // Consume the marker once when both clocks have been reconciled.
      if (uniqueCityCue(this.readyMarker,now)) this.readyMarker=now;
      return;
    }
    const action=localCityCue(kind);
    if(action){
      if(!this.sound.playAction(action.cue,action.level)){
        this.sound.foley('cloth-lift',undefined,.4,{pan:-.16,endPan:.18});
      }
      return;
    }
    if(kind==='land'||kind==='parachute-land'){
      this.landedAt=now;
      return;
    }
    if(['door','punch','kick','block','melee-hit','loot','objective'].includes(kind))this.sound.event(kind);
  }
  cue(success = true) { this.sound.tone(success ? 660 : 220, .25, .12, success ? 990 : 110); }
  suspend() {
    this.readyMarker=undefined; this.wasGrounded=false; this.lastLift=-Infinity;
    this.sound.suspend(); this.steps.reset(); this.landedAt=undefined; this.ambienceAt = -Infinity;
  }
  destroy() { this.sound.dispose(); }
}
