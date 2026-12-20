import test from 'node:test';
import assert from 'node:assert/strict';
import {ROYALE_LOADOUT_CHOICES} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleStarter.mjs';
import {WEAPON_BY_ID} from '../webapp/src/games/tiranastreets-november/shared/weapons.mjs';
import {weaponAnchors} from '../webapp/src/games/tiranastreets-november/street-career/weaponPose.mjs';
import {royaleHeldMotion,royaleNPCDisplayPose,royaleOpponentAnchors,royaleOpponentMuzzle,royaleOpponentPose} from '../webapp/src/games/tiranastreets-november/street-career/royaleHeldMotion.mjs';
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

test('the held muzzle matches a committed shot in world space across the loadout and cardinal turns',()=>{
 for(const {id} of ROYALE_LOADOUT_CHOICES)for(const heading of [0,Math.PI/2,-Math.PI/2,Math.PI]){
  const n=Object.freeze({x:7,y:4,z:-12,anim:'aim',heading,weapon:id,aimPitch:-.24});
  const {origin,pitch,right}=royaleOpponentPose(n,1,0,1/60,true,4,0,1);
  const local=v=>({x:origin.x+v.x,y:origin.y+v.y*Math.cos(pitch)+v.z*Math.sin(pitch),
   z:origin.z-v.y*Math.sin(pitch)+v.z*Math.cos(pitch)});
  const anchors=weaponAnchors(id),p=local(anchors.muzzle),grip=local(royaleOpponentAnchors(id).rightGrip);
  assert.ok(Math.hypot(grip.x-right.x,grip.y-right.y,grip.z-right.z)<1e-10);
  assert.ok(grip.z>.085,'dominant hand in front of the jacket');
  const muzzle=royaleOpponentMuzzle(n);
  assert.ok(Math.hypot(muzzle.x-(n.x+p.x*Math.cos(heading)+p.z*Math.sin(heading)),
   muzzle.z-(n.z-p.x*Math.sin(heading)+p.z*Math.cos(heading)),muzzle.y-(n.y+.009+p.y))<1e-10,id);
 }
});

test('a shot gives a brief impulse while reloading follows the magazine clock even on the move',()=>{
 for(const {id} of ROYALE_LOADOUT_CHOICES) {
  const duration=WEAPON_BY_ID.get(id).reload;
  const n={weapon:id,anim:'aim',firedAt:2};
  const pose=(t,calm=false)=>royaleOpponentPose(n,t,1,1/60,true,4,0,1,calm);
  assert.equal(pose(1.9).opponent.kick,0);
  assert.ok(pose(2).pitch>pose(2.08).pitch);
  assert.ok(pose(2,true).pitch<pose(2).pitch);
  assert.equal(pose(2.2).opponent.kick,0);
  assert.equal(pose(2.1).opponent.reload,0,'a shot does not eject a magazine');
  n.reloadUntil=3+duration;n.anim='run';
  const ready=pose(3),during=pose(3+duration*.5),after=pose(n.reloadUntil);
  assert.equal(during.opponent.reload,1);
  assert.ok(during.left.y<ready.left.y-.025,id);
  assert.deepEqual(pose(3+duration*.5),during,'a paused clock cannot repeat the gesture');
  assert.ok(ready.opponent.reload<1e-10);
  assert.equal(after.opponent.reload,0);
  n.anim='cover';
  assert.ok(royaleOpponentPose(n,8,0,1/60,true,0,1,0).opponent.guard>.95);
 }
});
