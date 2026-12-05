import {KART_LENGTH,kartBodyWidth} from '../../kartroyale/racingDimensions.mjs';

export const ROYALE_KART_LIMIT=6;
const KART_VARIANTS=['apex','oobi','ooli'];
const OFFSETS=[[6.5,0],[-6.5,0],[8,0],[-8,0],[6.5,2],[-6.5,2],[8,-2],[-8,-2],[0,4],[0,-4]];

/** Add already-owned Racing meshes to the mode-local fleet. Every candidate
 * must fit the existing collision world and leave a little space to pull out.
 * No road edits, procedural asset fallback, or traffic spawning. */
export function makeRoyaleCityKarts(parked,{isClear,separation}){
 const result=[];
 for(const anchor of parked){
  if(result.length>=ROYALE_KART_LIMIT)break;
  const heading=anchor.heading,fx=-Math.sin(heading),fz=-Math.cos(heading);
  const racingAsset=KART_VARIANTS[result.length%KART_VARIANTS.length];
  for(const [ahead,side] of OFFSETS){
   const x=anchor.x+ahead*fx+side*Math.cos(heading),z=anchor.z+ahead*fz-side*Math.sin(heading);
   const car={id:`royale-kart-${result.length+1}`,racingAsset,model:'kart',x,z,heading,
    w:kartBodyWidth(racingAsset),d:KART_LENGTH,speed:0,vx:0,vz:0,steering:0,driver:null,npcDriver:false};
   const fits=[0,.75,1.5,2.25,3].every(t=>{
    const p={...car,x:x+fx*t,z:z+fz*t};
    if(!isClear(p))return false;
    const clearance={...p,w:p.w+.75,d:p.d+.75};
    return !parked.some(other=>separation(clearance,other))&&!result.some(other=>separation(clearance,other));
   });
   if(fits){result.push(car);break;}
  }
 }
 return result;
}
