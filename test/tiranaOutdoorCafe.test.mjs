import test from 'node:test';
import assert from 'node:assert/strict';
import {cafeTerraceSites,sourceTerrace} from '../webapp/src/games/tirana-street-life/outdoorCafeCore.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {STREET_SOURCE} from '../webapp/src/games/tirana-street-life/streetSourceData.mjs';
import {MAPPED_TREES} from '../webapp/src/games/tirana-city-source/registry.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
const rules={
 clear:(q,pad)=>pointInUrbanBounds(q,pad)&&clearStreetPoint(q,pad),
 avoid:(x,z,pad)=>STREET_LIFE.stops.some(s=>Math.hypot(x-s.x,z-s.z)<pad+1.3)||MAPPED_TREES.some(t=>Math.hypot(x-t.x,z-t.z)<pad+.45)
};
test('source-checked candidates fit within scenery while preserving a through strip',()=>{
 const active=cafeTerraceSites(STREET_LIFE.storefronts,rules);
 assert.ok(active.length>=12&&active.length<=30);
 const sources=new Map(STREET_SOURCE.places.map(row=>[row.id,row.tags]));
 for(const a of active){
  const s=STREET_LIFE.storefronts.find(row=>row.id===a.id);
  assert.equal(sources.get(a.id)?.outdoor_seating,'yes');
  assert.ok(rules.clear(a,a.radius));
  assert.ok(!rules.avoid(a.x,a.z,a.radius));
  const side=(a.x-s.x)*Math.cos(s.yaw)-(a.z-s.z)*Math.sin(s.yaw);
  assert.ok(Math.abs(side)-a.radius>=.6);
 }
 assert.ok(active.every((a,i)=>active.slice(i+1).every(b=>Math.hypot(a.x-b.x,a.z-b.z)>=2.25)));
});
test('reject unverified, authored, obstructed and race-blocked candidates',()=>{
 const s={id:'local-fixture',terrace:true,buildingId:'host',width:4,x:0,z:0,yaw:0,kind:'cafe'};
 assert.equal(sourceTerrace({...s,terrace:false}),false);
 assert.equal(sourceTerrace({...s,visualStyle:'custom'}),false);
 assert.deepEqual(cafeTerraceSites([s],{clear:()=>true,blocked:()=>true}),[]);
 assert.deepEqual(cafeTerraceSites([s],{clear:(p)=>p.z!==.85}),[]);
 assert.equal(cafeTerraceSites([s],{clear:()=>true}).length,1);
});
test('the small reusable GLB retains four licensed in-project mesh parts',async()=>{
 const {readFile}=await import('node:fs/promises'),{createHash}=await import('node:crypto');
 const data=await readFile(new URL('../webapp/public/assets/tirana-streets/completion/cafe-terrace.glb',import.meta.url));
 assert.equal(createHash('sha256').update(data).digest('hex'),'5f8bd4cc57e318ed7b8933ec782e190924e0f4c3c91802f44631ec0029b7beee');
 assert.ok(data.length<22_000);
 const chunk=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());
 const root=chunk.nodes.find(n=>n.name==='cafe_terrace');
 assert.equal(root.children.length,4);
 assert.equal(chunk.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+chunk.accessors[p.indices].count/3,0),272);
});
