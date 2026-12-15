import assert from 'node:assert/strict';
import {test} from 'node:test';
import {isKalajaPromenade,KALAJA_PAVING_ID} from '../webapp/src/games/tirana-neighbourhood/kalajaPromenade.mjs';
import {corridorRoadMaterialId} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';

const cinema={a:[188.36,137.99],b:[262.47,108.92],walk:true,name:'Shëtitorja Murat Toptani'};
const spur={a:[274.75,104.16],b:[272.09,89.55],walk:true,name:'Rruga Murat Toptani'};
const drive={a:[272.09,89.55],b:[267.02,62.23],walk:false,name:'Rruga Murat Toptani',way:'469986175',tags:{surface:'asphalt'}};
test('match only retained exact mapped pedestrian stone and its metadata-light copy',()=>{
 assert(isKalajaPromenade(cinema));
 assert(isKalajaPromenade({...cinema,a:cinema.b,b:cinema.a,way:'458859558',tags:{surface:'paving_stones'}}));
 assert(isKalajaPromenade({...spur,way:'742358126',tags:{surface:'paving_stones'}}));
 for(const road of [drive,{...cinema,bridge:true},{...cinema,tunnel:true},{...cinema,tags:{surface:'asphalt'}},
  {...cinema,way:'469986175'},{...cinema,b:[262.47,109.12]},{...cinema,name:'Rruga Fuat Toptani'}])
   assert(!isKalajaPromenade(road));
});
test('one shared visual class, no geometrical mutation or resurfacing of the drive arm',()=>{
 const before=structuredClone(cinema);
 assert.equal(corridorRoadMaterialId(cinema),KALAJA_PAVING_ID);
 assert.equal(corridorRoadMaterialId(cinema,true),KALAJA_PAVING_ID);
 assert.equal(corridorRoadMaterialId(spur,true),KALAJA_PAVING_ID);
 assert.equal(corridorRoadMaterialId(drive),0);
 assert.deepEqual(cinema,before);
});
test('only the mapped unlabelled extension and castle walk receive the tile pattern',()=>{
 const extension={a:[385.94,64.43],b:[391.36,64.15],walk:true,name:'',way:'232051787'};
 const entry={a:[283.07,114.83],b:[290.07,129.36],walk:true,name:'Kalaja e Tiranës',way:'685126660'};
 for(const r of [extension,entry]){
  assert.ok(isKalajaPromenade(r));
  assert.ok(isKalajaPromenade({...r,a:r.b,b:r.a}));
  for(const patch of [{highway:'residential'},{bridge:true},{walk:false},{cycle:true},{surface:'asphalt'},
   {tags:{surface:'concrete'}},{way:'458859558'},{name:'Rruga Murat Toptani'}]){
   assert.ok(!isKalajaPromenade({...r,...patch}));
  }
 }
});
