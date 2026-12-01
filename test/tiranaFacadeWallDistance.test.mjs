import test from 'node:test';
import assert from 'node:assert/strict';
import {bounds, nearestFacadeBuildings, spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {facadeModules} from '../webapp/src/games/tirana-city-completion/facadeCore.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../webapp/src/games/tirana-neighbourhood/assets.mjs';
import {AGED_HOUSING_IDS} from '../webapp/src/games/tirana-city-source/housingRegistry.mjs';
import {COMPLETED_BUILDING_IDS} from '../webapp/src/games/tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../webapp/src/games/tirana-city-source/neighbourhoodProfiles.mjs';

test('a long wall crossing the detail radius competes even when both corners lie outside',()=>{
 const long={p:[[-100,0],[100,0],[100,12],[-100,12]]};
 const short={p:[[-1,-16],[1,-16],[1,-17],[-1,-17]]};
 const farther={p:[[-1,-30],[1,-30],[1,-31],[-1,-31]]};
 const viewer={x:0,z:-4};
 assert.deepEqual(nearestFacadeBuildings([short,farther,long],viewer,20,1),[long]);
 assert.deepEqual(nearestFacadeBuildings([short,farther,long],viewer,20,3),[long,short]);
});
test('ranks the closing wall, handles a closed duplicate point and preserves tie order',()=>{
 const a={id:'a',p:[[0,0],[50,0],[50,50],[0,50]]};
 const b={id:'b',p:[[0,0],[50,0],[50,50],[0,50],[0,0]]};
 const viewer={x:-2,z:25};
 assert.deepEqual(nearestFacadeBuildings([b,a],viewer,3,2),[b,a]);
 assert.deepEqual(nearestFacadeBuildings([b,a],viewer,2,2),[]);
});
test('mapped building 55972711 now qualifies for the real battery top 12 on its broad side',()=>{
 const viewer={x:-346.71665346336476,z:1179.0439981651905};
 const eligible=NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&!AGED_HOUSING_IDS.has(b.id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]);
 const candidates=spatialIndex(eligible,b=>bounds(b.p))(viewer.x,viewer.z,75);
 const target=candidates.find(b=>b.id==='55972711');
 assert.ok(target);
 assert.ok(Math.min(...target.p.map(([x,z])=>Math.hypot(x-viewer.x,z-viewer.z)))>80);
 const selected=nearestFacadeBuildings(candidates,viewer,80,12);
 assert.ok(selected.length<=12);
 assert.ok(selected.includes(target));
 const distance=(m)=>Math.hypot(m.x-viewer.x,m.z-viewer.z);
 const windows=selected.flatMap(b=>facadeModules(b,{allowEstimatedHeight:true}))
  .filter(m=>m.model==='window_bay').sort((a,b)=>distance(a)-distance(b)).slice(0,320);
 assert.equal(windows.length,320);
 assert.ok(windows.some(m=>m.buildingId===target.id));
});
