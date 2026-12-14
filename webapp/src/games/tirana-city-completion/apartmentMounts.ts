import {housingProfile} from '../tirana-east/housingCore.mjs';
import {plainCivilianWall,type Building} from '../tirana-neighbourhood/lowRiseFacade';
import {hash} from './placementCore.mjs';
import {roomCode} from './homeWindows';
import type {facadeModules} from './facadeCore.mjs';

type Bay=ReturnType<typeof facadeModules>[number];
export type Fitting='iron'|'screen'|'guard'|'shutters';
export type Mount={bay:Bay;fitting:Fitting;tint:number};
const panels=[0x94a49b,0xc08262,0xe2c391,0x628496,0xb5b0a0,0x779088];
const paint=[0x4f756e,0x89604a,0x53697c,0x688354,0xa39378,0x70685e];

/** Pair original kit entries before the distance sort. A side rail belongs to
 * a specific balcony. A shutter or guard belongs to a specific unobstructed
 * window. Never infer either from two unrelated, nearby world positions. */
export function apartmentMounts(b:Building,bays:Bay[],vacant?:(p:Bay)=>void):Mount[]{
  const t=b.tags;
  const result:Mount[]=[];
  if(!t||!['apartments','residential'].includes(t.building)||t.brand||t.government||t.healthcare||
    housingProfile(b)||!plainCivilianWall(b))return result;
  const seed=hash(String(b.id)),mix=Math.imul(seed^(seed>>>16),0x85ebca6b)>>>0;
  for(let i=0;i<bays.length;i++){
    const bay=bays[i],flat=bay.flat;
    // Only tagged apartments with a valid storey grid have this marker.
    // Dedicated east faces intentionally never get one.
    if(!flat||bay.model!=='window_bay'||flat.row<1)continue;
    const next=bays[i+1];
    const stack=(mix>>>9)+flat.column;
    if(!flat.sill){
      if(!next||next.model!=='balcony_bay'||next.buildingId!==bay.buildingId||
        next.x!==bay.x||next.y!==bay.y||next.z!==bay.z||next.yaw!==bay.yaw)continue;
      const screen=stack%3===0||(stack%3===1&&(flat.row+(mix>>>7))%4===0);
      result.push({bay:next,fitting:screen?'screen':'iron',tint:screen?panels[stack%panels.length]:0xb6af96});
      continue;
    }
    // The existing flowers and wall-mounted condensers own these bays.
    if(next?.model==='air_conditioner'||roomCode(bay)%4===1)continue;
    // Omit tiny paint-only bays at corners and leave some elevations plain.
    const scale=bay.scaleX??1;
    if(scale<.91||scale>1.2)continue;
    const choice=(stack+flat.row*3)%7;
    if(choice<2)result.push({bay,fitting:'guard',tint:0xbdbbb1});
    else if(choice<4)result.push({bay,fitting:'shutters',tint:paint[(mix>>>4)%paint.length]});
    // The space above an open sill or low metal guard is still free.
    // Shutter leaves, balconies and service bays have separate owners.
    if(choice<2||choice>=4)vacant?.(bay);
  }
  return result;
}
