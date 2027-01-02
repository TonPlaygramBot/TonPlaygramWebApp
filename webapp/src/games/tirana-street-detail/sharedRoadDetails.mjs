import {lakeCycling} from './lakeCycleways.mjs';
import {paintDepth} from './paintJoins.mjs';
import {CITY_COMPLETION} from '../tirana-city-completion/data.mjs';
import {STREET_NAMES} from './streetNameData.mjs';
import {GUIDE_SIGNS} from './guideSignsData.mjs';
import {URBAN_SIGNS} from './urbanSignsData.mjs';
import {JUNCTION_NAMES} from './junctionNameData.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {SIGNALS,SHOP} from '../tiranastreets/shared/streetLayout.mjs';
import {RIVER_PATHS} from '../tiranastreets/shared/landscape.mjs';
import {buildRoadDetails,createPostCollider,streetDetailProfile} from './roadDetailCore.mjs';
import {MAPPED_CYCLING} from '../tirana-city-source/registry.mjs';
import {cyclingDecals} from '../tirana-city-source/sourceCore.mjs';
import {myslymTrack} from './myslymCycleway.mjs';
import {districtCycling} from './districtCycleways.mjs';
import {detailedPath,reconcileCycling} from './centralCycleways.mjs';
import {dashAtCrossing,trimPaint} from './nodeZebras.mjs';
import {spatialIndex} from '../tirana-city-completion/placementCore.mjs';
const originalCycles=reconcileCycling(MAPPED_CYCLING.segments);
const cycles=Object.freeze(districtCycling(originalCycles,WORLD.roads));
const exclude=(x,z)=>Math.hypot(x-SHOP.x,z-SHOP.z)<12;
const common={
  junctionNames:JUNCTION_NAMES,streetNames:STREET_NAMES,
  guideSigns:GUIDE_SIGNS,urbanSigns:URBAN_SIGNS,
  // Remove visible concrete bollards and their physics from every city mode.
  posts:Object.freeze([]),
  cycles,
  parkCycles:Object.freeze(lakeCycling(WORLD.roads)),
  // Keep projected side tracks separate from independently mapped paths.
  sideTracks:Object.freeze(myslymTrack(WORLD.roads,cycles)),
  accuracy:'OSM cycling centrelines and side tags; missing widths and marking style are authored. Metal roadside railings retained; concrete bollards removed.'};

// Street and FPS already draw their own centre lines. Avoid constructing a
// second city-wide set just to discard it in paintBatches. The full source
// remains available to offline tools and any profile that draws those lines.
function prepare(includeCenter){
  const existing=buildRoadDetails(WORLD,{signals:SIGNALS,river:RIVER_PATHS,exclude,includeCycling:false,
    includePosts:false,includeCenter,staticNetwork:true,
    priority:{fixtures:CITY_COMPLETION.fixtures,arrows:CITY_COMPLETION.arrows,cycles:originalCycles}});
  const nearby=spatialIndex([...existing.crossingZones,...existing.priorityZones],c=>{
    const r=c.length+c.half+1;
    return [c.x-r,c.z-r,c.x+r,c.z+r];
  },24);
  const paint=cyclingDecals(cycles.filter(s=>!detailedPath(s)),WORLD,exclude).flatMap(p=>{
    const zones=nearby(p.x,p.z,Math.hypot(p.w,paintDepth(p))/2);
    return zones.length?trimPaint(p,zones):p;
  });
  const decals=Object.freeze([...existing.decals,...paint]);
  return {details:{...existing,...common,decals},nearby,includeCenter};
}
// Keep one network. If an editor requests the full catalogue later, it
// supersedes the compact version. Profiles already filter paint when batching.
let network;
function roadMap(includeCenter=false){
  if(!network||(includeCenter&&!network.includeCenter))network=prepare(includeCenter);
  return network;
}
export function streetDetailsFor(profile='street'){
  return roadMap(!streetDetailProfile(profile).skipPaint.includes('center')).details;
}
export const coversCrossing=(a,b,width,extension)=>dashAtCrossing(roadMap().nearby,a,b,width,extension);
export const STREET_DETAILS={...common,
  get decals(){return roadMap(true).details.decals;},
  get paintStats(){return roadMap(true).details.paintStats;},
  get priorityZones(){return roadMap(true).details.priorityZones;},
  get crossingZones(){return roadMap(true).details.crossingZones;}
};
export const collideDetailPosts=createPostCollider(STREET_DETAILS.posts);
export const detailPostObstacles=(origin={x:0,z:0})=>STREET_DETAILS.posts.map(p=>({x:p.x-origin.x,z:p.z-origin.z,w:p.radius*2,d:p.radius*2,h:p.height+.23,minY:.23}));
