import {insideRing} from '../tirana-environment/surfaceCore.mjs';
import {SKENDERBEJ_GREEN_RINGS} from '../tirana-environment/skenderbejGardenData.mjs';
import {pavementHeight} from './shared/streetLayout.mjs';
import {WORLD} from './shared/world.mjs';

const isTiranaSquare = WORLD.origin?.[0] === 41.3275 && WORLD.origin?.[1] === 19.8188;

// Curb height identifies the existing road and sidewalk bed, but not flat,
// mapped plazas. City grass islands are drawn above the plaza polygon.
export function recordedFootstepSurface(x,z,rain) {
  let paved = pavementHeight(x,z) > .08;
  if (!paved) {
    const point = [x,z];
    paved = WORLD.areas.some(ring => insideRing(point,ring)) &&
      !(isTiranaSquare && SKENDERBEJ_GREEN_RINGS.some(([,ring]) => insideRing(point,ring)));
  }
  return paved ? rain >= .35 ? 'step-wet' : 'step-paved' : 'step-soft';
}
