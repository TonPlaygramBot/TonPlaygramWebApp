import * as T from 'three';
import { TiranaCityScene } from '../tiranastreets/TiranaCityScene';
import { trackSurface } from './tyreBarrierCore.mjs';
import { TurnGuideLayer } from './TurnGuideLayer';
import type { Track } from './simulation.mjs';
export { inside, occupied } from './baseTiranaScenery';

/** No replacement shells, changed footprints, rescaled map or clipped buildings. */
export class TiranaScenery {
  readonly shared: TiranaCityScene;
  readonly group: T.Group;
  get localLights(){return this.shared.city.landscape.lighting.localLights;}
  private viewer = new T.Vector3();
  private guide?: TurnGuideLayer;
  constructor(readonly track: Track,readonly freeRoam=false,readonly nightBoulevard=false) {
    this.shared = new TiranaCityScene(true, freeRoam?undefined:track, true,nightBoulevard);
    this.group = this.shared.group;
    if(!freeRoam){
      // Match the exact triangles used by the wet tyre sampler. The general
      // scenery exclusion also has a buffer for trees and roadside furniture.
      const surface=trackSurface(track);
      const covers=(x:number,z:number)=>surface.clearance(x,z,.01)===0;
      this.shared.city.urbanRoads.raceCoverage=covers;
      this.shared.city.landscape.infrastructure.raceCoverage=covers;
      this.guide = new TurnGuideLayer(track);
      this.group.add(this.guide.group);
    }
  }
  update(x: number, z: number, battery: boolean, camera?: T.PerspectiveCamera) {
    this.viewer.set(x, 0, z);
    this.shared.update(this.viewer, performance.now() / 1000, battery, camera);
  }
  dispose() {
    this.guide?.dispose();
    this.shared.dispose();
  }
}
