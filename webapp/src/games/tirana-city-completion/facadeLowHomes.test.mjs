import {test} from 'node:test';
import assert from 'node:assert/strict';
import {facadeModules} from './facadeCore.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../tirana-neighbourhood/assets.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {COMPLETED_BUILDING_IDS} from './buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';

const a={id:'home-fixture',h:3.2,minHeight:0,tags:{building:'house'},p:[[0,0],[12,0],[12,7],[0,7]]};
const windows=b=>facadeModules(b,{allowEstimatedHeight:true}).filter(i=>i.model==='window_bay');

test('explicit one-storey house gets modeled windows on the existing polygon with room for the door',()=>{
 const all=facadeModules(a),door=all.find(p=>p.model==='entrance_bay'),wins=windows(a);
 assert.ok(door);assert.ok(wins.length>=6);
 for(const p of wins){
  assert.equal(p.y,1.53);
  assert.ok(p.y+1<a.h);
  if(Math.abs(p.yaw-door.yaw)<.01)assert.ok(Math.hypot(p.x-door.x,p.z-door.z)>=2.435);
 }
});

test('generic buildings, raised parts and protected buildings do not get invented low-home windows',()=>{
 for(const b of [{...a,tags:{building:'yes'}},{...a,part:true},{...a,name:'Named house'},
  {...a,minHeight:1},{...a,special:true},{...a,roofHeight:.8},{...a,tags:{...a.tags,historic:'yes'}},
  {...a,tags:{...a.tags,shop:'yes'}}])assert.equal(windows(b).length,0);
});

test('real neighbourhood inventory uses the existing shared layer and respects the art exclusions',()=>{
 const eligible=NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&!AGED_HOUSING_IDS.has(b.id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]);
 const homes=eligible.filter(b=>windows(b).some(p=>p.y===1.53));
 assert.ok(homes.length>100);const bins=new Set(homes.map(h=>`${Math.floor(h.p[0][0]/250)}:${Math.floor(h.p[0][1]/250)}`));
 assert.ok(bins.size>10);
 console.log({eligibleLowHomes:homes.length,rough250mCells:bins.size,modeledBays:homes.reduce((s,h)=>s+windows(h).filter(p=>p.y===1.53).length,0)});
});
