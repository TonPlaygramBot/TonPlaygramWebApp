import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CivilianPlateRegistry,civilianPaint,PAINT_PROFILES,PLATE_MOUNTS} from '../webapp/src/games/tiranastreets-november/shared/civilianAppearance.mjs';
import {VEHICLE_COLLECTION} from '../webapp/src/games/tiranastreets-november/shared/vehicleCollection.mjs';

test('unique fictional plates across ordinary traffic, parked and owner cars',()=>{
 const ids=[...Array.from({length:5000},(_,i)=>'traffic-'+i),...VEHICLE_COLLECTION.map(a=>'collection-'+a.id),...Array.from({length:120},(_,i)=>'car-'+i)];
 const a=new CivilianPlateRegistry(),b=new CivilianPlateRegistry();
 const plates=ids.map(id=>a.plateFor(id));
 assert.equal(new Set(plates).size,ids.length);
 for(let i=0;i<ids.length;i++){
  assert.match(plates[i],/^[A-HJ-NP-Z]{2} [0-9]{3} [A-HJ-NP-Z]{2}$/);
  assert.equal(a.plateFor(ids[i]),plates[i]);assert.equal(b.plateFor(ids[i]),plates[i]);
 }
 // Numeric traffic IDs occupy a reserved space, so streaming order is irrelevant.
 for(const id of ids.slice(0,5000).reverse())assert.equal(b.plateFor(id),a.plateFor(id));
});

test('paint selection is stable, model-specific and never changes parked exemplars',()=>{
 for(const [id,p] of Object.entries(PAINT_PROFILES)){
  const colors=new Set();
  for(let i=0;i<300;i++){
   const serial='traffic-'+i,first=civilianPaint(id,serial);
   assert.deepEqual(first,civilianPaint(id,serial));assert.ok(p.colors.includes(first.color));colors.add(first.color);
  }
  assert.equal(colors.size,new Set(p.colors).size,id);
  assert.equal(civilianPaint(id,'collection-'+id),undefined);
 }
 for(const id of ['benz','fiat','golf-gti','bugatti','motorbike','police'])assert.equal(civilianPaint(id,'traffic-3'),undefined);
});

test('all paint slots are exact untextured body materials in the actual selected source GLBs; plate dimensions are plausible',()=>{
 for(const a of VEHICLE_COLLECTION){
  const bytes=readFileSync(new URL('../webapp/public'+a.url,import.meta.url));
  const j=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  for(const name of PAINT_PROFILES[a.id]?.materials??[]){
   const mat=j.materials.find(m=>m.name===name);assert.ok(mat,a.id+': '+name);
   assert.equal(mat.pbrMetallicRoughness?.baseColorTexture,undefined);
   assert.notEqual(mat.alphaMode,'BLEND');
  }
  const rows=PLATE_MOUNTS[a.id];assert.equal(rows.length,a.id==='bugatti'?1:2,a.id);
  assert.ok(rows.at(-1)[0]<0);if(rows.length===2)assert.ok(rows[0][0]>0);
  for(const [x,y,z,w,h] of rows){
   assert.ok(Math.abs(x)<=a.length/2+.03);assert.ok(Math.abs(z)+w/2<a.width/2);
   assert.ok(y>0&&y+h/2<a.height);assert.ok(w>=.47&&w<=.53&&h>=.1&&h<=.13);
  }
 }
});
