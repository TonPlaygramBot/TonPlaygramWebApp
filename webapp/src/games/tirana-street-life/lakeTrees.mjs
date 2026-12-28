import {WOOD_STEMS} from './lakeTreeData.mjs';

// Positions and dimensions are artistic estimates inside surveyed woods.
// The unique prefix keeps inferred stems out of individual OSM node audits.
export const LAKE_TREES=WOOD_STEMS.flatMap(([way,points])=>points.map(([x,z],i)=>{
 const seed=(way^Math.imul(i+1,2654435761))>>>0;
 return {id:'lake-wood/'+way+'/'+i,sourceId:'way/'+way,x,z,seed,
  shape:'upright',height:8+seed%7,crown:4.8+((seed>>>9)%23)/10,
  zone:'estimated-area-canopy',accuracy:'Estimated canopy inside mapped woodland'};
}));

export function lakeTreeSolids(){
 return LAKE_TREES.map(({id,x,z,crown})=>{
  const r=crown*.045;
  return {id:'trunk:'+id,fixture:true,baseY:0,minY:0,h:3.5,
   p:[[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]]};
 });
}
