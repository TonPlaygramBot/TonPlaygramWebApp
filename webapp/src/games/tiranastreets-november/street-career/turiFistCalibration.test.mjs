import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {humanoidBones} from './humanoidRig.mjs';
import {calibrateHumanoidFist,poseHumanoidFist,mapTuriHandAnatomy,turiFistWeight,solveHumanoidGrip,humanoidPalmPoint} from './humanoidHands.mjs';

const fingers=['index','middle','ring','pinky'];
function turiBind(){
 const file=readFileSync(new URL('../../../../public/assets/tirana-streets/players/turi.glb',import.meta.url));
 assert.equal(file.toString('ascii',0,4),'glTF');
 const gltf=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
 const joints=new Set(gltf.skins.flatMap(s=>s.joints));
 const objects=gltf.nodes.map((n,i)=>{
  const o=joints.has(i)?new T.Bone():new T.Object3D();
  o.name=n.name??'';
  if(n.matrix)o.matrix.fromArray(n.matrix).decompose(o.position,o.quaternion,o.scale);
  else {
   if(n.translation)o.position.fromArray(n.translation);
   if(n.rotation)o.quaternion.fromArray(n.rotation).normalize();
   if(n.scale)o.scale.fromArray(n.scale);
  }
  return o;
 });
 gltf.nodes.forEach((n,i)=>n.children?.forEach(c=>objects[i].add(objects[c])));
 const root=new T.Group();
 for(const i of gltf.scenes[gltf.scene??0].nodes)root.add(objects[i]);
 root.updateMatrixWorld(true);
 return {root,bones:humanoidBones(root)};
}

for(const side of ['left','right'])test('original Turi '+side+' finger chains close into the palm on a rotated wrist',()=>{
 const {root,bones:raw}=turiBind();
 const bones=mapTuriHandAnatomy(raw);
 const joint=n=>bones.get(side+'hand'+n);
 const point=n=>joint(n).getWorldPosition(new T.Vector3());
 const wrist=joint('');
 assert.equal(joint(''),raw.get(side+'hand'));
 for(let k=1;k<=4;k++){
  assert.equal(joint('thumb'+k),raw.get(side+'handindex'+k));
  assert.equal(joint('index'+k),raw.get(side+'handthumb'+k));
  assert.match(joint('index'+k).name,/Thumb/);
  assert.match(joint('thumb'+k).name,/Index/);
 }
 const unaffected=mapTuriHandAnatomy(bones);
 assert.equal(unaffected.get(side+'handthumb1'),joint('thumb1'));
 assert.equal(unaffected.get(side+'handindex1'),joint('index1'));
 for(const finger of ['thumb',...fingers]){
  for(let k=1;k<=3;k++)assert.equal(joint(finger+(k+1)).parent,joint(finger+k),finger+' joint '+k);
 }
 assert.equal(calibrateHumanoidFist(bones,side),true);
 // Independently derive the intended anatomical palm side from the verified
 // mirrored Turi rig. Run it again under actor yaw and wrist roll.
 root.rotation.y=.71;
 wrist.rotateZ(.35);
 root.updateMatrixWorld(true);
 const wristStart=wrist.quaternion.clone(), neutral=new Map([...bones].map(([n,b])=>[n,b.quaternion.clone()]));
 const normal=point('index1').sub(point('pinky1')).cross(point('middle1').sub(point(''))).normalize().multiplyScalar(side==='left'?-1:1);
 const initial=fingers.map(f=>point(f+'4'));
 poseHumanoidFist(root,bones,side,0);
 for(const [key,q] of neutral)assert.ok(bones.get(key).quaternion.equals(q));
 poseHumanoidFist(root,bones,side,1);
 for(const [i,f] of fingers.entries())assert.ok(point(f+'4').sub(initial[i]).dot(normal)>.004,f+' fingertip moved away from palm');
 for(const f of ['thumb',...fingers]){
  for(let n=1;n<=3;n++){
   const key=side+'hand'+f+n;
   assert.ok(bones.get(key).quaternion.angleTo(neutral.get(key))<.48,f+' overbent at joint '+n);
  }
 }
 assert.ok(wrist.quaternion.equals(wristStart),'finger posing must not rotate the wrist');
});

test('selected unarmed idle, guard, contact and recovery use separate closure',()=>{
 assert.equal(turiFistWeight(false,null,false),0);
 assert.equal(turiFistWeight(false,null,true),.26);
 assert.equal(turiFistWeight(true,null,true),.72);
 assert.equal(turiFistWeight(false,.38,true),1);
 assert.equal(turiFistWeight(false,1,true),.26);
 assert.ok(turiFistWeight(false,.9,true)<.6);
});

for(const side of ['left','right'])test('Turi '+side+' palm faces its contact normal on a fictional handle',()=>{
 const {root,bones:raw}=turiBind();
 const bones=mapTuriHandAnatomy(raw);
 assert.ok(calibrateHumanoidFist(bones,side));
 const target=humanoidPalmPoint(bones,side);
 const out=side==='left'?-1:1;
 const desired=new T.Vector3(out,0,0);
 assert.ok(solveHumanoidGrip(root,bones,side,target,new T.Vector3(0,1,0),desired,.9));
 const p=s=>bones.get(side+'hand'+s).getWorldPosition(new T.Vector3());
 const along=p('middle1').sub(p('')).normalize();
 const normal=p('index1').sub(p('pinky1')).cross(along).normalize().multiplyScalar(out);
 assert.ok(normal.dot(desired)>.99,'mirrored anatomical palm faces away from its contact');
});

test('Turi’s local left support pose reduces excessive bend without moving its contact',()=>{
 const take=(corrected)=>{
  const {root,bones:raw}=turiBind();
  const bones=mapTuriHandAnatomy(raw);
  assert.ok(calibrateHumanoidFist(bones,'left'));
  const pos=n=>bones.get(n).getWorldPosition(new T.Vector3());
  const left=pos('leftarm');
  const target=left.clone().add(new T.Vector3(.14,-.22,.21));
  const config={inward:new T.Vector3(0,0,-1),meters:.15};
  assert.ok(solveHumanoidGrip(root,bones,'left',target,new T.Vector3(-1,0,.1),new T.Vector3(0,1,0),.82,config,corrected));
  const wrist=pos('lefthand'), forearm=wrist.clone().sub(pos('leftforearm')).normalize();
  const fingers=pos('lefthandmiddle1').sub(wrist).normalize();
  return {angle:forearm.angleTo(fingers),contact:humanoidPalmPoint(bones,'left')};
 };
 const control=take(false), corrected=take(true);
 assert.ok(corrected.angle<control.angle-.20, `control ${control.angle}; candidate ${corrected.angle}`);
 assert.ok(corrected.angle<.87, `candidate ${corrected.angle}`);
 assert.ok(corrected.contact.distanceTo(control.contact)<.0015,`contact moved ${corrected.contact.distanceTo(control.contact)}`);
});
