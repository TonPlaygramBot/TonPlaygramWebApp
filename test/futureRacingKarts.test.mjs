import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {FUTURE_KART_CONCEPTS} from '../webapp/src/games/kartroyale/futureKartConcepts.mjs';
import {KARTS,defaultKartForSlot} from '../webapp/src/games/kartroyale/vehicleCatalog.mjs';
import {buildFutureKart} from '../webapp/src/games/kartroyale/futureKartModel.mjs';
import {KART_LENGTH,KART_WIDTH} from '../webapp/src/games/kartroyale/racingDimensions.mjs';

const originals=['apex','oobi','oodi','ooli','oopi','photon','vortex','aegis'];
const added=['razor-01','ion-02','trail-03','aero-04','drift-05','forge-06'];
test('six chosen concepts join the original eight without weapons or unlocks',()=>{
 assert.deepEqual(KARTS.map(k=>k.id),[...originals,...added]);
 assert.ok(FUTURE_KART_CONCEPTS.every(k=>!k.shield&&!k.ammunition&&k.speed<=1.10&&k.handling<=1.23));
  for(let slot=0;slot<24;slot++)assert.equal(defaultKartForSlot(slot).id,originals[slot%8]);
});
function rig(model){
 const entries={};
 for(const n of ['body','wheel_fl','wheel_fr','wheel_rl','wheel_rr','steer_fl','steer_fr','driver_mount',
  'driver_eye','steering_wheel','pedal_brake','pedal_throttle','exhaust_mount']){
  const part=model.getObjectByName(n);
  assert.ok(part,n);entries[n]=part.position.toArray();
 }
 return entries;
}
function metrics(model){
 const bounds=new T.Box3().setFromObject(model,true);
 let tris=0,draws=0;
 model.traverse(n=>{if(n.isMesh){
  draws++;tris+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3;
  assert.ok(!n.material.transparent);
  assert.ok(n.geometry.attributes.position.array.every(Number.isFinite));
 }});
 return {bounds,tris,draws};
}
for(const spec of FUTURE_KART_CONCEPTS)test(spec.name+' retains the same racing rig in both quality tiers',()=>{
 const high=buildFutureKart(spec.id),low=buildFutureKart(spec.id,true);
 assert.deepEqual(rig(high),rig(low));
 const a=metrics(high),b=metrics(low);
 for(const {bounds,draws} of [a,b]){
  assert.ok(bounds.min.x>=-1&&bounds.max.x<=1&&bounds.min.y>=-.005&&bounds.max.y<=1.5);
  assert.ok(bounds.min.z>=-1.34&&bounds.max.z<=1.34&&draws<=32);
  assert.ok((bounds.max.x-bounds.min.x)*KART_LENGTH/(bounds.max.z-bounds.min.z)<=KART_WIDTH+.015);
 }
 assert.ok(a.tris<=11500&&b.tris<=5900&&b.tris<a.tris);
 assert.ok(high.userData.features.length>=20);
});
test('all designs have distinct near-form feature sets',()=>{
 const names=FUTURE_KART_CONCEPTS.map(k=>buildFutureKart(k.id).userData.features.join('|'));
 assert.equal(new Set(names).size,6);
});
