const root = '/assets/tirana-street-audio/v1';
export const STREET_AUDIO_FILES = Object.freeze({
  stone: root + '/stone-steps.mp3',
  sand: root + '/sand-steps.mp3',
  vehicle: root + '/vehicle.mp3',
  traffic: root + '/traffic.mp3'
});

export function recordedStreetClip(key, sequence) {
  const n = Number.isSafeInteger(sequence) && sequence >= 0 ? sequence : 0;
  if (['step-paved','step-wet','step-soft'].includes(key)) {
    // R/L recordings alternate; wet pavement keeps the stone transients softer.
    const start = (n % 6) * .6;
    return { bank: key === 'step-soft' ? 'sand' : 'stone', start, duration:.55,
      gain:key === 'step-wet' ? .70 : .83, cutoff:key === 'step-wet' ? 4200 : undefined };
  }
  if (key === 'door') return {bank:'vehicle',start:0,duration:1.12,gain:.83};
  if (key === 'door-close') return {bank:'vehicle',start:1.2,duration:1.12,gain:.86};
  if (key === 'ignition') return {bank:'vehicle',start:4.2,duration:1.12,gain:.92};
  if (key === 'crash-heavy') return {bank:'vehicle',start:2.4,duration:.55,gain:1};
  if (key === 'crash-light') return {bank:'vehicle',start:3 + (n % 2) * .6,duration:.55,gain:.79};
  return null;
}

// Motorbikes and bicycles have no car door. A restored occupied seat is not an entry.
export function hasRecordedDoor(kind) { return kind === 'combustion' || kind === 'electric'; }
export function recordedVehicleTransition(previous, next) {
  if (previous === undefined || previous?.id === next?.id) return {close:false,ignition:false};
  return {close:!!(previous || next), ignition:!previous && !!next?.combustion};
}
