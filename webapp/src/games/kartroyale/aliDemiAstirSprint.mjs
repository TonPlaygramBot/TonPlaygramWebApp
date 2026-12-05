import {WORLD} from './racingWorld.mjs';
import {buildingClearance} from './raceCourse.mjs';
import {planOpenCitySprint,sprintRoadGraph} from './openCitySprint.mjs';

// Exact nodes in the pinned mapped road network, not inferred road connectors.
const START='1447.9,-50.32',FINISH='-2756.72,-32.87';
const MIN_CENTRE_CLEARANCE=1.8;

/** Offline authoring/validation entry, not a runtime lobby option. */
export function buildAliDemiAstirSprint(){
 const roads=sprintRoadGraph(WORLD.roads),checked=new Map();
 if(!roads.byStreet.get('Rruga Ali Demi')?.has(START)||
    !roads.byStreet.get('Rruga Teodor Keko')?.has(FINISH))return null;
 const allowEdge=(a,b,{length})=>{
  const key=[a.join(','),b.join(',')].sort().join(':');
  if(!checked.has(key)){
   const samples=Math.ceil(length/2.5);let usable=true;
   for(let i=0;i<=samples;i++){
    const t=i/samples;
    if(buildingClearance(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)<MIN_CENTRE_CLEARANCE){usable=false;break;}
   }
   checked.set(key,usable);
  }
  return checked.get(key);
 };
 const routes=planOpenCitySprint(roads,START,FINISH,{allowEdge});
 if(!routes)return null;
 return {
  source:WORLD.regionalSource.sha256,start:roads.points.get(START),finish:roads.points.get(FINISH),
  title:'Ali Demi → Astir',routes,
 };
}

let validated;
/** Reuse the pinned route calculation between garage and rematches. */
export function loadAliDemiAstirSprint(){
  if(validated===undefined)validated=buildAliDemiAstirSprint();
  return validated;
}
