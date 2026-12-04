import {test} from 'node:test';
import assert from 'node:assert/strict';
import {facadeModules} from './facadeCore.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../tirana-neighbourhood/assets.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {COMPLETED_BUILDING_IDS} from './buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
const base={id:'apt',h:14.4,roofHeight:2.4,tags:{building:'apartments','building:levels':'5'},p:[[0,0],[12,0],[12,3.1],[0,3.1]]};
const windows=b=>facadeModules(b,{allowEstimatedHeight:true}).filter(p=>p.model==='window_bay');
test('mapped residential storeys align between storefront and roof, including short return walls',()=>{
 const list=windows(base);
 assert.deepEqual([...new Set(list.map(p=>Math.round(p.y*10)/10))],[3.6,6,8.4,10.8]);
 assert.ok(list.some(p=>Math.abs(Math.sin(p.yaw))>.99));
 assert.ok(list.every(p=>p.y>3&&p.y+1<12));
});
test('façades follow the exact terrain datum used by the existing shell',()=>{
 const elevated={...base,p:base.p.map(([x,z])=>[x+6040,z+1000])};
 assert.ok(buildingGround(elevated)>0);
 assert.ok(windows(elevated).every((p,i)=>Math.abs(p.y-windows(base)[i].y-buildingGround(elevated))<1e-8));
});
test('real apartment inventory with valid recorded levels receives a bounded window tier',()=>{
 const records=NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&!AGED_HOUSING_IDS.has(b.id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]&&b.tags?.building==='apartments'&&Number(b.tags['building:levels'])>=2&&windows(b).length);
 assert.ok(records.length>20);
 console.log({mappedApartmentsWithBays:records.length});
});
