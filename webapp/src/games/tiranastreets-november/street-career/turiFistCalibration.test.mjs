import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {humanoidBones} from './humanoidRig.mjs';
import {calibrateHumanoidFist,poseHumanoidFist} from './humanoidHands.mjs';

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
 const {root,bones}=turiBind();
 const joint=n=>bones.get(side+'hand'+n);
 const point=n=>joint(n).getWorldPosition(new T.Vector3());
 const wrist=joint('');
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
