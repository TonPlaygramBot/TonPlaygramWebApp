import {signMount,POST_OFFSET,POST_RADIUS} from '../../../tirana-city-completion/signMount.mjs';
import {shardBins} from '../../../tirana-city-completion/shardBins.mjs';
import { CITY_COMPLETION } from '../../../tirana-city-completion/data.mjs';
import { todiWasteRestorations } from '../../../tirana-city-completion/todiWasteRestorations.mjs';
import { mappedKiosks, selectStreetKioskPilot } from '../../../tirana-city-source/streetKioskPilotPlacement.mjs';
import { groundHeight } from '../../../tirana-east/terrainCore.mjs';
import { NEIGHBOURHOOD } from '../../../tirana-neighbourhood/data.mjs';
import { pointInUrbanBounds } from '../../../tiranastreets/shared/urbanBounds.mjs';

// Match the local X/Z axes of CityCompletionLayer and StreetKiosks. Do not
// extend the solid to the awning or turn a fixture into a walkable rooftop.
function box(id,{x,z,yaw=0},baseY,width,depth,h) {
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const p=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[
    x+(c*u*width+s*v*depth)/2,z+(c*v*depth-s*u*width)/2
  ]);
  return {id,p,baseY,h,fixture:true};
}

export function* careerFixtureSolids(world) {
  const bins=CITY_COMPLETION.fixtures;
  for (const bin of [...bins,...todiWasteRestorations(bins),...shardBins(world.roads??[],groundHeight)]) {
    const large=bin.kind==='waste_container';
    if ((!large && bin.kind!=='litter_bin') || !pointInUrbanBounds(bin,large?1.2:.5)) continue;
    const y=bin.y??groundHeight(bin.x,bin.z)+.065;
    yield large ? {...box('bin:'+bin.id,bin,y,1.56,.99,1.285),wheeled:true,yaw:bin.yaw} : box('bin:'+bin.id,bin,y,.615,.642,1.09);
  }
  // The direction boards stand on two legs. Keep the gap open to rays
  // and retire both posts atomically when either base gives way.
  for(const raw of bins){
    if(!['speed','stop','give_way','parking','direction'].includes(raw.kind))continue;
    const site=signMount(raw);
    if(!pointInUrbanBounds(site,.5))continue;
    const wide=site.kind==='direction',mountId='post:'+site.kind+':'+site.id;
    for(const offset of wide?[-POST_OFFSET,POST_OFFSET]:[0]){
      const x=site.x+Math.cos(site.yaw)*offset,z=site.z-Math.sin(site.yaw)*offset;
      const width=wide?2*POST_RADIUS:.13;
      yield {...box(mountId+':'+offset,{x,z},groundHeight(x,z),width,width,2.2),mountId,breakaway:'sign',material:'metal'};
    }
  }
  const places=NEIGHBOURHOOD.places;
  for (const site of mappedKiosks(places))
    yield box('kiosk:'+site.id,site,groundHeight(site.x,site.z)+.075,1.9,1.08,2.26);
  for (const variant of ['nena-tereza','myslym-shyri']) {
    const site=selectStreetKioskPilot(world,places,undefined,variant);
    if (!site) continue;
    yield box('kiosk:'+site.id,site,groundHeight(site.x,site.z)+.075,2.4,1.51,2.3);
    const {x,z}=site.cabinet;
    yield box('kiosk:'+site.id+':cooler',{x,z,yaw:site.yaw},groundHeight(x,z)+.075,.64,.65,1.87);
  }
}
