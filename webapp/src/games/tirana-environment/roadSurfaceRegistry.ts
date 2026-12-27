import {WORLD} from '../tiranastreets/shared/world.mjs';
import {generatedPavingRing, clipRingToBounds, type BendCaps, type Polygon, type Road} from './roadSurfaceCore.mjs';
import {cityRoadMasks} from './cityRoadMasks';
import {PavingMasks, PavingPartition} from './pavingPartition';
import {cutChannels} from './riverGeometry';
import {pavementFrame} from './pavementFinish.mjs';
import {streetSurfaceStyle, streetProjection, reviewedSurface} from '../tirana-neighbourhood/streetCorridorMaterial.mjs';
import {attachedSide} from '../tirana-neighbourhood/sidewalkLevels';
export function prepareRoadSurfaceIndex(){return cityRoadMasks().carriageway;}
export function cutRoads(polygon:Polygon){return prepareRoadSurfaceIndex()(polygon);}

type Cell={roads:Road[],bounds:number[]};
type Surface={
  r:Road;polygon:Polygon;base:number;raised:boolean;right:boolean|undefined;
  frame:ReturnType<typeof pavementFrame>;projection:ReturnType<typeof streetProjection>;
};

// Preserve both stages of the original road/channel mask before resolving
// ownership. Order within a level is the same across adjacent cells.
export function* pavingDonors(cell:Cell,bends:BendCaps):Generator<Surface|undefined>{
  const paths:Surface[]=[],aprons:Surface[]=[];
  for(const road of cell.roads){
    const ring=generatedPavingRing(road,bends);
    if(ring){
      const clipped=clipRingToBounds(ring,cell.bounds);
      if(clipped.length>=3){
        const r=reviewedSurface(road);
        const frame=pavementFrame(r),base=streetSurfaceStyle(r,true),projection=streetProjection(r,base);
        for(const dry of cutChannels(clipped))for(const polygon of cutRoads(dry)){
          const first=polygon[0][0];
          const right=projection&&first?first[0]*projection.x+first[1]*projection.z+projection.bias>0:undefined;
          const raised=attachedSide(frame,right);
          const item={r,polygon,base,projection,right,raised,frame};
          if(raised)yield item;
          else (r.walk?paths:aprons).push(item);
        }
      }
    }
    yield;
  }
  yield* paths;
  yield* aprons;
}

const buildings=new PavingMasks();
let nextBuilding=0;
export function* groundFootprints(){
  // Share the static broad phase across both renderers, populate only on
  // demand and leave cancellation-safe checkpoints for the city work queue.
  while(nextBuilding<WORLD.buildings.length){
    const end=Math.min(WORLD.buildings.length,nextBuilding+256);
    while(nextBuilding<end)buildings.addBuilding(WORLD.buildings[nextBuilding++]);
    yield;
  }
  return buildings;
}

export function* pavingCell(cell:Cell,bends:BendCaps,footings?:PavingMasks){
  const partition=new PavingPartition(yield* groundFootprints(),footings);
  for(const item of pavingDonors(cell,bends)){
    if(item)for(const polygon of partition.claim(item.polygon,!!item.r.walk))yield {...item,polygon};
    yield;
  }
}
