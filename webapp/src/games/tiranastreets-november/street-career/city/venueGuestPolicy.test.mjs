import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
import {guestAllowed,guestAtVisit,guestAnchor,GUEST_ANCHORS} from './venueGuestPolicy.mjs';
test('all twelve exact assets are distinct and fit a one actor budget',()=>{
 assert.equal(VENUE_GUESTS.length,12);
 assert.equal(VENUE_GUESTS.find(a=>a.id==='venue-guest-12').height,1.55);
 assert.equal(new Set(VENUE_GUESTS.map(a=>a.sha256)).size,12);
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
