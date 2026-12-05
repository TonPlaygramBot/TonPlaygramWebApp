import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {petroMarketRow,petroMarketSteps} from './petroMarketRow.mjs';

const bay=petroMarketRow(NEIGHBOURHOOD).find(b=>b.name==='AKUAREL'&&b.elevation==='raised');
const treads=bay?petroMarketSteps(bay):[];
const first=treads[0],last=treads.at(-1);
const outer=first?.z+first?.depth/2,inner=last?.z-last?.depth/2;
/** Smooth player support under the visible treads. This is one exterior
 * raised access only, above the unchanged pavement; never a doorway or void. */
export function petroRaisedLandingHeight(x,z,floor){
 if(!bay||!first||!last||Math.abs(x-bay.x)>2||Math.abs(z-bay.z)>2)return undefined;
 const dx=x-bay.x,dz=z-bay.z,c=Math.cos(bay.yaw),s=Math.sin(bay.yaw);
 const u=c*dx-s*dz,v=s*dx+c*dz;
 if(Math.abs(u-first.x)>first.w/2||v<inner||v>outer)return undefined;
 const t=Math.min(1,Math.max(0,(outer-v)/(outer-inner)));
 return Math.max(floor,.08+(last.top-.08)*t);
}

