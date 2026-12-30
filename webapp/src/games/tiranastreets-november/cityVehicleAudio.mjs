import {roadVehicleFor} from './shared/vehicleCollection.mjs';
import {bikeFor} from './shared/bikeCatalog.mjs';
import {vehicleWeight} from './street-career/vehiclePresentation.mjs';

// Game mix parameters, not recordings or simulations of actual models.
export function cityVehicleVoice(car, weight = vehicleWeight(car)){
  const speed=Math.min(55,Number.isFinite(car?.speed) ? Math.abs(car.speed) : 0);
  let kind='off', hz=28, gain=0, cutoff=240;
  if(car&&!car.burning&&!car.destroyed){
    const bike=bikeFor(car)?.id;
    if(bike==='city-bicycle'||bike==='mountain-bike')kind='pedal';
    else if(bike==='delivery-ebike'||roadVehicleFor(car)?.id==='jaguar'){
      kind='electric';hz=72+speed*5;cutoff=hz*1.2;
      gain=Math.min(.022,Math.max(0,speed-.3)*.0017);
    }else if(bike==='city-scooter'||bike==='street-motorcycle'){
      kind='motorbike';hz=42+speed*4.2;cutoff=310+speed*3;
      gain=.029+Math.min(.049,speed*.0018);
    }else{
      kind='combustion';hz=(28+speed*3)*(1-.08*weight);cutoff=240*(1-.15*weight);
      gain=.035+Math.min(.08,speed*.001);
    }
  }
  return {kind,hz,gain,cutoff};
}

/** Bounded rolling layer for tires, with a quieter pedal-bike profile. */
export function cityVehicleMix(car, kind, rain = 0) {
  const speed = kind === 'off' ? 0 : Math.min(55, Number.isFinite(car?.speed) ? Math.abs(car.speed) : 0);
  const wet = Number.isFinite(rain) ? Math.max(0, Math.min(1, rain)) : 0;
  const motor = kind === 'combustion' || kind === 'motorbike';
  const wave = kind === 'electric' ? 'sine' : kind === 'motorbike' ? 'triangle' : 'sawtooth';
  // Tire scrub follows resolved sideways movement, including the recovery
  // from a slide. A held brake or turned steering wheel alone makes no sound.
  const slip = Number.isFinite(car?.slip) ? Math.abs(car.slip) : 0;
  const scrub = kind === 'pedal' ? 0 : Math.min(1, Math.max(0, slip-.08)*4) * Math.min(1, speed/9);
  return {
    wave,
    body: motor ? (kind === 'motorbike' ? .25 : .40) : 0,
    rollGain: Math.min(kind === 'pedal' ? .025 : .075, Math.max(0, speed - .55)
      * (kind === 'pedal' ? .0015 : .00245) * (1 + wet * .47 + scrub * .55)),
    rollCutoff: 310 + speed * 12 + wet * 520 + scrub * 680
  };
}

export function closestAudibleResponse(point, units, maxDistance = 130) {
  let nearest = null, best = maxDistance;
  for (const unit of units) {
    if (!(unit.responding || unit.responsePhase === 'responding') || unit.burning || unit.destroyed || unit.health === 0) continue;
    const distance = Math.hypot(point.x - unit.x, point.z - unit.z);
    if (distance < best) { nearest = unit; best = distance; }
  }
  return nearest ? { unit: nearest, distance: best } : null;
}
