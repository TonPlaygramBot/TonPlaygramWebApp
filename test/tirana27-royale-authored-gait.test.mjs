import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Bone,Group,Matrix4,Quaternion,Vector3} from '../webapp/node_modules/three/build/three.module.js';
import {ROYALE_GAIT_CLIPS as clips} from '../webapp/src/games/tiranastreets-november/street-career/royaleGaitData.mjs';
import {advanceRoyaleAuthoredGait as advance,sampleRoyaleAuthoredFoot as sample} from '../webapp/src/games/tiranastreets-november/street-career/royaleAuthoredGait.mjs';
import {humanoidBones,solveHumanoidLimb} from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import {royaleAppearance} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleHumanRoster.mjs';
import {HumanoidAnimation} from '../webapp/src/games/tiranastreets-november/street-career/humanoidAnimation.mjs';

test('the four imported clips contain authored, finite rootless stance cycles',()=>{
 assert.deepEqual(Object.values(clips).map(x=>x.source),['Crouch_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop','Walk_Loop']);
 const probe=new Vector3();
 for(const [kind,{duration,tracks}] of Object.entries(clips)){
  assert.ok(duration>0);
  for(const side of ['left','right']){
   assert.deepEqual(tracks[side][0],tracks[side].at(-1));
   let lift=0;
   for(let i=0;i<32;i++){
    sample({kind,phase:i/32,mix:1},side,0,1,probe);
    lift=Math.max(lift,probe.y);
    assert.ok(probe.toArray().every(Number.isFinite)&&probe.y>=0&&probe.y<.17&&Math.abs(probe.z)<.55,kind);
   }
   assert.ok(lift>.02,kind);
  }
 }
});
test('cadence is frame-rate independent, follows travel direction, and resets on leaving gameplay',()=>{
 for(const [speed,low,fast,kind] of [[2,false,false,'walk'],[2,true,false,'crouch'],[6,false,false,'jog'],[11,false,true,'sprint']]){
  const a=advance(undefined,speed,low,fast,1/30);
  const b=advance(advance(undefined,speed,low,fast,1/60),speed,low,fast,1/60);
  assert.equal(a.kind,kind);
  assert.ok(Math.abs(a.weight-b.weight)<1e-12&&Math.abs(a.phase-b.phase)<1e-12);
 }
 const jog=advance(undefined,6,false,false,1/60),run=advance(jog,11,false,true,1/60);
 assert.equal(run.from,'jog');assert.ok(run.mix>0&&run.mix<1);
 const a=sample(run,'left',0,1,new Vector3()), b=sample(run,'left',1,0,new Vector3());
 assert.ok(a.length()-b.length()<1e-10&&Math.abs(a.z-b.x)<1e-10&&a.y===b.y);
 assert.equal(advance(run,11,false,true,1/60,false),undefined);
});
function rig(file){
 const b=readFileSync(new URL('../webapp/public/assets/tirana-streets/'+file,import.meta.url));
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12))), joints=new Set(g.skins.flatMap(s=>s.joints));
 const objs=g.nodes.map((n,i)=>{
  const o=joints.has(i)?new Bone():new Group();o.name=n.name??'';
  if(n.matrix)new Matrix4().fromArray(n.matrix).decompose(o.position,o.quaternion,o.scale);
  if(n.translation)o.position.fromArray(n.translation);
  if(n.rotation)o.quaternion.fromArray(n.rotation);
  if(n.scale)o.scale.fromArray(n.scale);
  return o;
 });
 g.nodes.forEach((n,i)=>n.children?.forEach(child=>objs[i].add(objs[child])));
 const model=new Group(),root=new Group();model.add(...g.scenes[g.scene??0].nodes.map(i=>objs[i]));root.add(model);root.updateMatrixWorld(true);
 return {root,model,bones:humanoidBones(root)};
}
test('Turi real rig solves all four authored foot tracks without moving world root',()=>{
 const {root,bones}=rig('players/turi.glb'),rest=new Map([...bones].map(([k,v])=>[k,v.quaternion.clone()]));
 for(const kind of Object.keys(clips)){
  for(let phase=0;phase<1;phase+=.11)for(const side of ['left','right']){
   for(const [k,q] of rest)bones.get(k).quaternion.copy(q);
   const foot=bones.get(side+'foot'),before=foot.getWorldPosition(new Vector3());
   const p=sample({kind,phase,mix:1},side,0,1,new Vector3()).add(before);
   assert.ok(solveHumanoidLimb(root,bones,side,p,true));
   assert.ok(foot.getWorldPosition(new Vector3()).toArray().every(Number.isFinite));
   assert.deepEqual(root.position.toArray(),[0,0,0]);
  }
 }
});
test('the saved Operator appearance follows Field motion without the retired shoe controls',()=>{
 const {root,model,bones}=rig('battle-royale/field.glb');
 const a=new HumanoidAnimation(root,model);
 const npc=royaleAppearance({kind:'royale-opponent',avatarId:'royale-operator',health:100,motion:'run',anim:'run',speed:4.9});
 assert.equal(npc.avatarId,'royale-field');
 for(let i=1;i<=30;i++)a.update(npc,i/60,1/60,4.9,0);
 assert.equal(a.royaleGait,undefined);
 const good=bones.get('leftleg').quaternion.clone();
 a.update(npc,.52,.016,4.9,undefined);
 assert.equal(a.royaleGait,undefined);
 assert.ok(new Quaternion().copy(bones.get('leftleg').quaternion).angleTo(good)>1e-5);
 a.dispose();
});
