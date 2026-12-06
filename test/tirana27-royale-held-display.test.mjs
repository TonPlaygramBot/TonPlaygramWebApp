import test from 'node:test';
import assert from 'node:assert/strict';
import {ROYALE_LOADOUT_CHOICES} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleStarter.mjs';
import {royaleHeldMotion,royaleNPCDisplayPose} from '../webapp/src/games/tiranastreets-november/street-career/royaleHeldMotion.mjs';
import {npcWeaponPose} from '../webapp/src/games/tiranastreets-november/shared/npcWeaponPose.mjs';

test('every current loadout prop preserves established hold and aim endpoints',()=>{
 assert.equal(ROYALE_LOADOUT_CHOICES.length,17);
 for(const {id} of ROYALE_LOADOUT_CHOICES){
  const n={x:1,y:2,z:3,heading:.3,weapon:id,aimPitch:.1};
  for(const aimed of [false,true]){
   const motion=royaleHeldMotion(id,0,aimed,undefined,0,true);
   const display=royaleNPCDisplayPose(n,motion);
   const baseline=npcWeaponPose({...n,anim:aimed?'aim':'idle'});
   for(const field of ['origin','left','right','pitch','length']) {
    if(typeof display[field]==='number') assert.ok(Math.abs(display[field]-baseline[field])<1e-12,id);
    else for(const axis of ['x','y','z'])assert.ok(Math.abs(display[field][axis]-baseline[field][axis])<1e-12,id);
   }
   assert.equal(n.anim,undefined);
  }
 }
});
test('hold-to-aim response is continuous and independently frame-rate consistent',()=>{
 for(const {id} of ROYALE_LOADOUT_CHOICES){
  const a=royaleHeldMotion(id,0,true,undefined,1/60);
  const b=royaleHeldMotion(id,a.aim,true,undefined,1/60);
  const c=royaleHeldMotion(id,0,true,undefined,1/30);
  assert.ok(a.aim>0&&a.aim<b.aim&&b.aim<1,id);
  assert.ok(Math.abs(b.aim-c.aim)<1e-12,id);
  assert.equal(royaleHeldMotion(id,b.aim,false,undefined,0,true).aim,0);
 }
});
test('all props keep reload blend bounded and zero at either animation endpoint',()=>{
 const heights=new Set();
 for(const {id} of ROYALE_LOADOUT_CHOICES){
  const middle=royaleHeldMotion(id,0,false,.5,1/60);
  const start=royaleHeldMotion(id,0,false,0,1/60);
  const end=royaleHeldMotion(id,0,false,1,1/60);
  assert.equal(start.lower,0);assert.equal(end.lower,0);
  assert.equal(middle.reload,1);assert.ok(middle.lower>0&&middle.lower<=.145,id);
  heights.add(middle.lower.toFixed(3));
 }
 assert.ok(heights.size>=4);
});
