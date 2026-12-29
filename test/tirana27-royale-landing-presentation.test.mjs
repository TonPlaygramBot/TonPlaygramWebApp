import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Bone,Group,Matrix4} from '../webapp/node_modules/three/build/three.module.js';
import {RoyaleLandingCue,RoyaleAthleticCue} from '../webapp/src/games/tiranastreets-november/street-career/royaleLandingCue.mjs';
import {applyRoyaleTraversalAccent,applyRoyaleAthleticAccent,royaleCrouchPhase} from '../webapp/src/games/tiranastreets-november/street-career/royaleAuthoredMotion.mjs';
import {humanoidBones} from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import {QUATERNIUS_ROYALE_TRAVERSAL as clips} from '../webapp/src/games/tiranastreets-november/street-career/royaleTraversalClipData.mjs';
import {createBody,stepMotor} from '../webapp/src/games/tiranastreets-november/street-career/playerCore.mjs';
import {stepRoyaleGlide} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleInsertion.mjs';

const dt=1/60;
const space={surface:()=>.08,clearance:()=>true,move(p,dx,dz){p.x+=dx;p.z+=dz;}};
const observe=(cue,b,time,gliding=false,enabled=true)=>cue.sample({enabled,dt,time,grounded:b.grounded,landUntil:b.landUntil,gliding});
test('jump motor collision, not jump input or first placement, starts the authored landing',()=>{
 const cue=new RoyaleLandingCue(),b=createBody(),p={x:0,z:0},state={mode:'royale-local-3d',elapsed:0},intent={x:0,y:0,yaw:0,pitch:0};
 assert.equal(observe(cue,b,0),undefined);
 b.jumpUntil=.18;
 let observedAir=false,landed=false;
 for(let i=1;i<=100;i++){
  state.elapsed=i*dt;
  stepMotor(state,p,b,intent,dt,space,()=>{},()=>{});
  const result=observe(cue,b,state.elapsed);
  if(!b.grounded){observedAir=true;assert.equal(result,undefined);}
  if(observedAir&&b.grounded){assert.ok(result);assert.equal(result.phase,0);landed=true;break;}
 }
 assert.ok(landed);
 assert.ok(observe(cue,b,state.elapsed+.06).weight>.8);
 assert.equal(observe(cue,b,state.elapsed+.34),undefined);
});
test('the actual Royale glide touchdown starts one land cue even without a motor land timestamp',()=>{
 const cue=new RoyaleLandingCue(),b={y:1,yaw:0,grounded:false,vx:0,vz:-9,vy:-4.8},p={x:0,z:0},chute={open:true,steer:0,brake:0};
 let arrived=false;
 for(let i=0;i<40;i++){
  const now=i*dt,landing=stepRoyaleGlide(p,b,chute,{x:0,y:0},space,1.78,dt);
  const result=observe(cue,b,now,chute.open);
  if(landing){assert.deepEqual(result,{phase:0,weight:0});arrived=true;break;}
  assert.equal(result,undefined);
 }
 assert.ok(arrived);assert.equal(b.landUntil,undefined);
});
test('brief stair contacts, gameplay suppression, and rematch time reset do not play a false cue',()=>{
 const cue=new RoyaleLandingCue(),floor={grounded:true,landUntil:0};
 assert.equal(observe(cue,floor,4),undefined);
 assert.equal(observe(cue,{grounded:false},4+dt),undefined);
 assert.equal(observe(cue,{grounded:true,landUntil:4.2},4+2*dt),undefined);
 observe(cue,{grounded:false},5,true);
 assert.equal(observe(cue,floor,5.1,false,false),undefined);
 assert.equal(observe(cue,floor,0),undefined);
 assert.equal(royaleCrouchPhase(clips.crouch.duration),0);
});
function original(path){
 const bytes=readFileSync(new URL('../webapp/public/assets/tirana-streets/'+path,import.meta.url));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12))),joints=new Set(gltf.skins.flatMap(s=>s.joints));
 const nodes=gltf.nodes.map((n,i)=>{
  const o=joints.has(i)?new Bone():new Group();o.name=n.name??'';
  if(n.matrix)new Matrix4().fromArray(n.matrix).decompose(o.position,o.quaternion,o.scale);
  if(n.rotation)o.quaternion.fromArray(n.rotation);
  if(n.translation)o.position.fromArray(n.translation);
  if(n.scale)o.scale.fromArray(n.scale);
  return o;
 });
 gltf.nodes.forEach((n,i)=>n.children?.forEach(j=>nodes[i].add(nodes[j])));
 const root=new Group();root.add(...gltf.scenes[gltf.scene??0].nodes.map(i=>nodes[i]));root.updateMatrixWorld(true);
 return {root,bones:humanoidBones(root)};
}
test('verified authored landing and crouched idle move the original rigs without root motion',()=>{
 for(const path of ['players/turi.glb','battle-royale/field.glb']){
  for(const kind of ['land','crouch']){
   const {root,bones}=original(path),snapshot=new Map([...bones.values()].map(b=>[b,{q:b.quaternion.clone().normalize(),p:b.position.clone(),s:b.scale.clone()}]));
   assert.ok(applyRoyaleTraversalAccent(root,bones,kind,.29,1)>=3);
   assert.deepEqual(root.position.toArray(),[0,0,0]);
   assert.ok([...snapshot].some(([bone,{q}])=>bone.quaternion.angleTo(q)>.003),kind);
   assert.ok([...snapshot].every(([bone,{q,p,s}])=>bone.quaternion.angleTo(q)<.181&&bone.position.equals(p)&&bone.scale.equals(s)),kind);
  }
 }
});

test('athletic jump layer uses pre-jump walking or running, never stationary, ledge or parachute',()=>{
 const observe=(cue,time,grounded,travelSpeed=0,vy=5,gliding=false)=>cue.sample({enabled:true,time,grounded,travelSpeed,vy,gliding});
 const moving=new RoyaleAthleticCue(),stationary=new RoyaleAthleticCue(),drop=new RoyaleAthleticCue();
 observe(moving,0,true,6.2);observe(stationary,0,true,0);observe(drop,0,true,6.2);
 assert.ok(observe(moving,.05,false));
 assert.equal(observe(stationary,.05,false),undefined);
 assert.equal(observe(drop,.05,false,5,-3),undefined);
 assert.ok(observe(moving,.13,false).takeoffWeight>.6);
 assert.ok(observe(moving,.35,false).airWeight>.6);
 assert.equal(observe(moving,.4,false,9,4,true),undefined);
 assert.equal(observe(moving,.55,true),undefined);
});
test('athletic takeoff and air clips visibly move the original Turi upper body, not the root',()=>{
 for(const kind of ['takeoff','air']){
  const {root,bones}=original('players/turi.glb');
  const before=new Map([...bones.values()].map(b=>[b,b.quaternion.clone().normalize()]));
  assert.ok(applyRoyaleAthleticAccent(root,bones,kind,.62,1)>=3);
  assert.ok([...before].some(([b,q])=>b.quaternion.angleTo(q)>.003),kind);
  assert.deepEqual(root.position.toArray(),[0,0,0]);
 }
});
