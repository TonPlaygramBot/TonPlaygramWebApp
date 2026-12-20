import {WORLD} from '../tiranastreets/shared/world.mjs';
import {roadSurfaceMasks,staticRoadBends} from './roadSurfaceCore.mjs';

// The three ground layers use the same static source network. Keep the
// index lazy and independent of any one scene's lifetime or camera.
let masks:ReturnType<typeof roadSurfaceMasks>|undefined;
export function cityRoadMasks(){
  return masks??=roadSurfaceMasks(WORLD.roads,64,staticRoadBends(WORLD.roads));
}
