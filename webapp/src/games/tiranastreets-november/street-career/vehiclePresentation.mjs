import { drivingScale } from '../shared/drivingScale.mjs';

// Shared visual and sound response for the existing handling classes.
// This is a presentation blend, not a second set of physics parameters.
export function vehicleWeight(car) {
  if (!car) return 0;
  switch (drivingScale(car).kind) {
    case 'bus':
    case 'van':
    case 'armored': return 1;
    case 'suv': return .6;
    default: return 0;
  }
}
