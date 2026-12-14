import {TRACKS, makeTrack} from './simulation.mjs';
import {buildRaceCatalog} from './raceCatalog.mjs';
import {placeRaceStartGrid} from './raceStartGrid.mjs';
import {URBAN_ROUTE_LAYOUT_VERSION} from './urbanRouteQuality.mjs';
import {CUP_ROUTES} from './careerCupRoutes.mjs';

const returns=new Map();
let cups;

// The reverse event is a separate closed layout, with its own start, ordering,
// heading, timing gates, road book, strip/ramp plan and lap records. Never
// rotate or write to the shared multiplayer point array.
export function makeCareerCourse(id){
  if(id.startsWith('return-')){
    if(returns.has(id))return returns.get(id);
    const source=id.slice(7);
    if(!TRACKS.some(t=>t.id===source))throw Error('Unknown return leg');
    const base=makeTrack(source);
    const {points,startGrid}=placeRaceStartGrid(base.points.map(p=>({...p})).reverse());
    const track={...base,id,name:base.name+' · Return',points,startGrid};
    returns.set(id,track);
    return track;
  }
  if(id.startsWith('cup-')){
    if(!cups)cups=buildRaceCatalog({TRACKS:[],CUPS:[],normalizeTrack:id=>id},[],[],
      CUP_ROUTES.map(route=>({...route,mapVersion:URBAN_ROUTE_LAYOUT_VERSION,routeClass:'main-roads'})));
    return cups.makeTrack(id);
  }
  return makeTrack(id);
}

export const RETURN_LEGS=TRACKS.map((t,i)=>({
  id:'return-'+t.id,name:t.name,number:i+1,target:i<10?2:1,
  requires:t.id,series:'return'
}));
export const CITY_CUP=CUP_ROUTES.map((t,i)=>({
  id:t.id,name:t.name,number:i+1,target:Math.max(1,3-Math.floor(i/2)),
  requires:i?CUP_ROUTES[i-1].id:null,series:'cup'
}));
export const CAREER_COURSES=[...TRACKS,...RETURN_LEGS,...CITY_CUP];
