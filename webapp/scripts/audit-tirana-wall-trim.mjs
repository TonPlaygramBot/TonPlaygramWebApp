// Offline inventory, before viewer distance, shop reservations and draw caps.
// Compare the same buildings with and without the near kit's edge mask.
import assert from 'node:assert/strict';
import {WORLD} from '../src/games/tiranastreets/shared/world.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../src/games/tiranastreets/shared/rooftopSiteConfig.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {coveredTo,indexPartyWalls} from '../src/games/tirana-neighbourhood/partyWalls.mjs';
import {buildingGround} from '../src/games/tirana-east/terrainCore.mjs';
import {facadeModules} from '../src/games/tirana-city-completion/facadeCore.mjs';
import {HERO_IDS} from '../src/games/tirana-neighbourhood/assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../src/games/tirana-city-completion/buildingRegistry.mjs';
import {AGED_HOUSING_IDS} from '../src/games/tirana-city-source/housingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../src/games/tirana-city-source/neighbourhoodProfiles.mjs';

const active=new Map(WORLD.buildings.map(b=>[b.id,b]));
const mapped=NEIGHBOURHOOD.buildings.filter(({id})=>!HERO_IDS.has(id)&&
 !COMPLETED_BUILDING_IDS.has(id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[id]&&
 !DEDICATED_ACCESS_BUILDING_IDS.has(String(id)));
const partyWalls=indexPartyWalls(mapped.map(b=>active.get(b.id)??b));
const counts={joinedBuildings:0,joinedFaces:0,coveredFaces:0,affectedBuildings:0,omitted:0,byModel:{}};
for(const site of mapped){
 const b=active.get(site.id)??site;
 const shared=site.p.filter(p=>partyWalls.has(p));
 if(!shared.length)continue;
 // The production path builds its index from the shell and looks it up
 // from the unmodified source array. A cloned polygon would break this.
 assert.equal(b.p,site.p,site.id);
 counts.joinedBuildings++;
 counts.joinedFaces+=shared.length;
 const base=buildingGround(b);
 for(const p of shared)if(coveredTo(partyWalls.get(p),base)>=b.h-.02)counts.coveredFaces++;
 if(AGED_HOUSING_IDS.has(site.id)||(b.reviewedWall!=null&&b.reviewedElevation==null))continue;
 const near=b.originalHeight!=null&&b.h!==b.originalHeight?{...site,h:b.h,reviewedElevation:b.reviewedElevation}:site;
 const before=facadeModules(near,{allowEstimatedHeight:true});
 const after=facadeModules(near,{allowEstimatedHeight:true,partyWalls});
 assert.ok(before.length>=after.length,site.id);
 if(before.length!==after.length)counts.affectedBuildings++;
 counts.omitted+=before.length-after.length;
 for(const {model} of before)counts.byModel[model]=(counts.byModel[model]??0)+1;
 for(const {model} of after)counts.byModel[model]--;
}
assert.ok(counts.affectedBuildings>0&&counts.joinedFaces>counts.coveredFaces);
console.log(JSON.stringify(counts,null,2));
