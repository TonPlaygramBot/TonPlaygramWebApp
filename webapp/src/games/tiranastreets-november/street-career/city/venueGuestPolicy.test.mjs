import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
import {guestAllowed,guestAtVisit,guestAnchor,guestAnchors,guestVisit,GUEST_PAIRS,GUEST_ANCHORS,PEACEFUL_CAST,peacefulCastPreference,peacefulCastSeed,nextPeacefulCast} from './venueGuestPolicy.mjs';
test('all sixteen exact assets are distinct and fit a one actor budget',()=>{
 assert.equal(VENUE_GUESTS.length,16);
 assert.equal(VENUE_GUESTS.find(a=>a.id==='venue-guest-12').height,1.55);
 assert.equal(guestAtVisit(12).height,1.85);
 assert.equal(guestVisit(13)[0].height,1.85);
 assert.equal(new Set(VENUE_GUESTS.map(a=>a.sha256)).size,16);
 for(let i=0;i<VENUE_GUESTS.length;i++){
  const a=guestAtVisit(i),b=fs.readFileSync(new URL('../../../../../public'+a.url,import.meta.url));
  assert.equal(b.length,a.bytes);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex'),a.sha256);
  assert.ok(a.bytes<8*1024*1024);
  assert.ok(a.triangles<=44000);
  assert.equal(a.joints,22);
  const json=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  assert.equal(json.skins.length,1);
  assert.equal(json.skins[0].joints.length,a.joints);
  assert.equal(json.meshes.length,1);
  const prim=json.meshes[0].primitives[0];
  assert.equal(json.accessors[prim.indices].count/3,a.triangles);
  const skin=prim.attributes;
  assert.ok(Number.isInteger(skin.JOINTS_0)&&Number.isInteger(skin.WEIGHTS_0));
 }
});
test('only calm unarmed local free roam near the leisure court accepts guests',()=>{
 const good={active:true,high:true,hidden:false,solo:true,paused:false,freeRoam:true,player:{health:100,weapon:'punch',wanted:0},nearDist:12,calm:true};
 assert.equal(guestAllowed(good),true);
 for(const [k,v] of Object.entries({active:false,high:false,hidden:true,solo:false,paused:true,freeRoam:false,nearDist:24,calm:false}))assert.equal(guestAllowed({...good,[k]:v}),false,k);
 for(const p of [{health:0},{wanted:1},{weapon:'other'},{carId:'car'},{aircraftId:'plane'},{input:{fire:true}},{arrest:{}}])assert.equal(guestAllowed({...good,player:{...good.player,...p}}),false);
});
test('placement refuses obstructed anchor, never changes navigation',()=>{
 assert.equal(guestAnchor({surface:()=>0,clearance:()=>false},()=>0),null);
 assert.deepEqual(guestAnchor({surface:()=>.5,clearance:()=>true},()=>.4),{...GUEST_ANCHORS[0],y:.5});
 const second=guestAnchor({surface:()=>1,clearance:p=>p.x===GUEST_ANCHORS[1].x},()=>.9);
 assert.deepEqual(second,{...GUEST_ANCHORS[1],y:1});
});

test('validated pair variants replace both solo selections, obey total budget, originals unchanged',()=>{
 assert.equal(GUEST_PAIRS.length,3);
 const pairedIds=GUEST_PAIRS.flat().map(a=>a.id);
 assert.equal(new Set(pairedIds).size,6);
 for(const pair of GUEST_PAIRS){
 assert.equal(pair.length,2);
 assert.equal(new Set(pair.map(a=>a.id)).size,2);
 assert.equal(new Set(pair.map(a=>a.sha256)).size,2);
 let triangles=0,mipBytes=0,transfer=0;
 for(const a of pair){
  const b=fs.readFileSync(new URL('../../../../../public'+a.url,import.meta.url));
  assert.equal(b.length,a.bytes);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex'),a.sha256);
  const jEnd=20+b.readUInt32LE(12),json=JSON.parse(b.subarray(20,jEnd).toString());
  assert.equal(json.skins.length,1);
  assert.equal(json.skins[0].joints.length,22);
  assert.equal(json.meshes.length,1);
  assert.equal(json.meshes[0].primitives.length,1);
  assert.equal(json.accessors[json.meshes[0].primitives[0].indices].count/3,a.triangles);
  assert.equal(json.images.length,3);
  for(const image of json.images){
   const v=json.bufferViews[image.bufferView],at=jEnd+8+(v.byteOffset??0);
   assert.equal(b.readUInt8(at),137);
   let w=b.readUInt32BE(at+16),h=b.readUInt32BE(at+20);
   assert.ok(w<=1536&&h<=1536);
   while(true){mipBytes+=w*h*4;if(w===1&&h===1)break;w=Math.max(1,w>>1);h=Math.max(1,h>>1);}
  }
  triangles+=a.triangles;transfer+=a.bytes;
 }
 assert.ok(triangles<=44000);
 assert.ok(mipBytes<=32*1024*1024);
 assert.ok(transfer<8*1024*1024);
 }
 for(let i=0;i<256;i++){
  const solo=guestAtVisit(i),visit=guestVisit(i);
  const pair=GUEST_PAIRS.find(p=>p.some(a=>a.id===solo.id));
  if(pair)assert.equal(visit,pair);
  else assert.deepEqual(visit,[solo]);
 }
});
test('pair placement is atomic and checks both dynamic and ground clearance',()=>{
 const w={surface:()=>0,clearance:()=>true};
 assert.equal(guestAnchors(w,()=>0,2).length,2);
 for(const rejected of GUEST_ANCHORS){
  assert.equal(guestAnchors(w,()=>0,2,p=>p.x!==rejected.x),null);
  assert.equal(guestAnchors({...w,clearance:p=>p.x!==rejected.x},()=>0,2),null);
  assert.equal(guestAnchors(w,x=>x===rejected.x?NaN:0,2),null);
  assert.equal(guestAnchors(w,()=>0,1,p=>p.x!==rejected.x).length,1);
 }
 assert.equal(guestAnchors(w,()=>0,3),null);
});


test('explicit peaceful cast selection covers every identity with no duplicate groups',()=>{
 const seen=new Set();assert.equal(PEACEFUL_CAST.length,13);
 for(const {id} of PEACEFUL_CAST){
  const visit=guestVisit(peacefulCastSeed(id,999));assert(visit.some(a=>a.id===id));assert.ok(visit.length<=2);
  for(const a of visit){assert(!seen.has(a.id));seen.add(a.id);}
 }
 assert.equal(seen.size,16);assert.equal(peacefulCastPreference('unknown'),null);
 assert.equal(peacefulCastSeed(null,42),42);assert.equal(peacefulCastSeed('',42),42);
 assert.deepEqual(guestVisit(peacefulCastSeed('venue-guest-15',0)).map(x=>x.id),['venue-guest-15','venue-guest-16']);
});

test('automatic peaceful visits cover all groups before repeats',()=>{
 for(const start of [0,1,12,65535,0xffffffff]){
  let cursor=start,groups=new Set(),ids=new Set();
  for(let i=0;i<13;i++){
   const v=nextPeacefulCast(cursor);cursor=v.next;const members=guestVisit(v.seed);const group=members.map(x=>x.id).join('/');
   assert(!groups.has(group));groups.add(group);for(const m of members)ids.add(m.id);
  }
  assert.equal(groups.size,13);assert.equal(ids.size,16);
 }
});
