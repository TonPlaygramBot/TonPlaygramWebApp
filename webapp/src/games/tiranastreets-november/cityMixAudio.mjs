import {vehicleWeight} from './street-career/vehiclePresentation.mjs';

// Only neutral Foley assignments; never vary by weapon model or infer real acoustics.
const root = '/assets/tirana-street-audio/v2';
export const CITY_MIX_AUDIO_FILES = Object.freeze({
  'game-cues': root+'/game-cues.mp3',
  'motor-idle': root+'/motor-idle.wav',
  'motor-drive': root+'/motor-drive.wav'
});
const layout = Object.freeze({
  'action-pop':       [[0,.55],[.6,.55]],
  'motion-swish':     [[1.2,.55]],
  'motion-cloth':     [[1.8,.55]],
  'action-click':     [[2.4,.55]],
  'action-latch':     [[3,.55]],
  'contact-metal':    [[3.6,.55]],
  'contact-glass':    [[4.2,.55]],
  'action-boom':      [[4.8,1.75]]
});
export function cityMixClip(cue, sequence = 0) {
  const variants = Object.hasOwn(layout,cue) ? layout[cue] : undefined;
  if (!variants) return null;
  const n = Number.isSafeInteger(sequence) && sequence >= 0 ? sequence : 0;
  const [start,duration] = variants[n % variants.length];
  return {start,duration};
}
export function worldCityCue(kind, hitKind) {
  if (kind === 'shot') return {cue:'action-pop',level:.62};
  if (kind === 'reload') return {cue:'action-click',level:.27};
  if (kind === 'launch' || kind === 'missile') return {cue:'motion-swish',level:.52};
  if (kind === 'blast' || kind === 'vehicle-explosion' || kind === 'explosion')
    return {cue:'action-boom',level:.70};
  if (kind === 'fracture') return {cue:'contact-glass',level:.56};
  if (kind === 'vehicle-disabled') return {cue:'contact-metal',level:.43};
  if (kind === 'hit' && (hitKind === 'vehicle' || hitKind === 'building' ||
      hitKind === 'ground' || hitKind === 'prop'))
    return {cue:'contact-metal',level:.23};
  return null;
}
export function localCityCue(kind) {
  if (kind === 'throw') return {cue:'motion-swish',level:.37};
  if (kind === 'vault' || kind === 'parachute-open') return {cue:'motion-cloth',level:.38};
  if (kind === 'reload-complete') return {cue:'action-latch',level:.35};
  return null;
}
/** A single in-game timeline can submit the same completion marker twice per tick. */
export function uniqueCityCue(previous, time) {
  return Number.isFinite(time) && (!Number.isFinite(previous) ||
    time < previous || time - previous >= .12);
}
const bounded=(x,lo,hi) => Math.min(hi,Math.max(lo,x));
const ease=t=>t*t*(3-2*t);
export function recordedMotorMix(car, weight = vehicleWeight(car)) {
  const speed=bounded(Number.isFinite(car?.speed)?Math.abs(car.speed):0,0,45);
  const acceleration=Number.isFinite(car?.acceleration)?car.acceleration:0;
  const forwardLoad=bounded(acceleration*Math.sign(car?.speed||1)/7,0,1);
  const rpm=bounded(Number.isFinite(car?.rpm)?(car.rpm-900)/5300:speed/27,0,1);
  const demand=ease(bounded(speed/23*.64+rpm*.24+forwardLoad*.12,0,1));
  const level=.125+Math.min(.05,speed*.0013)+forwardLoad*.02;
  const pitch=1-.08*weight, brightness=1-.15*weight;
  return {
    idle:{rate:(.86+rpm*.22+demand*.16)*pitch,gain:level*(1-demand),cutoff:(660+speed*10)*brightness},
    drive:{rate:(.79+rpm*.32+demand*.14)*pitch,gain:level*demand,cutoff:(840+speed*12+forwardLoad*200)*brightness}
  };
}
