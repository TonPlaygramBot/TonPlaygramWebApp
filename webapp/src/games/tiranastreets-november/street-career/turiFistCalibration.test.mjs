import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {selectedPlayerUrl} from '../playerCatalog.mjs';
import {humanoidBones} from './humanoidRig.mjs';
import {poseTuriHeldHand,calibrateHumanoidFist,poseHumanoidFist,mapTuriHandAnatomy,turiFistWeight,solveHumanoidGrip,humanoidPalmPoint,correctTuriWalkFingers,curlHumanoidFingers} from './humanoidHands.mjs';

const fingers=['index','middle','ring','pinky'];
function turiBind(url='/assets/tirana-streets/players/turi.glb'){
 const file=readFileSync(new URL('../../../../public'+url,import.meta.url));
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

test('active Turi bends all 30 phalanges without twist, crossover or cumulative curl',()=>{
 const {root,bones:raw}=turiBind(selectedPlayerUrl()),bones=mapTuriHandAnatomy(raw);
 const rest=new Map([...bones.values()].map(b=>[b,b.quaternion.clone()]));
 for(const side of ['left','right']){
  assert.ok(calibrateHumanoidFist(bones,side));
  const joint=n=>bones.get(side+'hand'+n);
  const point=n=>joint(n).getWorldPosition(new T.Vector3());
  joint('').rotateX(.74);root.rotation.y=1.2;
  const edge=point('index1').sub(point('pinky1')).normalize();
  const normal=edge.clone().cross(point('middle1').sub(point(''))).normalize().multiplyScalar(side==='left'?-1:1);
  const thumb=point('thumb4');
  for(const strength of [.1,.4,.7,1]){
   poseHumanoidFist(root,bones,side,strength,rest);
   for(const finger of ['thumb',...fingers])for(let k=1;k<=3;k++){
    const bone=joint(finger+k),child=joint(finger+(k+1));
    assert.equal(child.parent,bone);
    const turn=rest.get(bone).clone().invert().multiply(bone.quaternion);
    const along=child.position.clone().normalize();
    const twist=new T.Vector3(turn.x,turn.y,turn.z).dot(along);
    assert.ok(Math.abs(twist)<1e-6,side+finger+k+' twisted');
    assert.ok(Math.abs(turn.w)<1,side+finger+k+' did not bend');
   }
   for(let i=1;i<fingers.length;i++){
    const spacing=point(fingers[i-1]+4).sub(point(fingers[i]+4)).dot(edge);
    assert.ok(spacing>.01,'adjacent fingers folded across each other');
   }
   const held=point('middle4');
   curlHumanoidFingers(root,bones,side,normal,strength);
   assert.ok(held.distanceTo(point('middle4'))<1e-6,'closure accumulated across frames');
  }
  assert.ok(thumb.sub(point('thumb4')).dot(edge)>.01,'thumb should oppose the fingers');
  for(const finger of fingers)for(let k=1;k<=3;k++){
   const segment=new T.Line3(point(finger+k),point(finger+(k+1)));
   const tip=point('thumb4');
   assert.ok(segment.closestPointToPoint(tip,true,new T.Vector3()).distanceTo(tip)>.014);
  }
 }
});

test('active Walk keeps the authored index motion, bends inward on both hands and holds a paused sample',async()=>{
 const bytes=readFileSync(new URL('../../../../public'+selectedPlayerUrl(),import.meta.url));
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
 const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
 const bones=mapTuriHandAnatomy(humanoidBones(scene));
 const sides=['left','right'];
 for(const side of sides)assert.ok(calibrateHumanoidFist(bones,side));
 const mixer=new T.AnimationMixer(scene),walk=animations.find(c=>c.name==='Walk');
 mixer.clipAction(walk).play();
 const rotations=()=>new Map([...bones].map(([k,b])=>[k,b.quaternion.clone()]));
 for(let frame=0;frame<24;frame++){
  mixer.update(walk.duration/24);
  const source=rotations();
  correctTuriWalkFingers(bones,0);
  for(const [k,q] of source)assert.ok(bones.get(k).quaternion.equals(q));
  correctTuriWalkFingers(bones);
  for(const side of sides){
   const point=n=>bones.get(side+'hand'+n).getWorldPosition(new T.Vector3());
   const axis=point('index1').sub(point('pinky1')).cross(point('middle1').sub(point(''))).normalize().multiplyScalar(side==='left'?-1:1);
   const dir=k=>point('index'+(k+1)).sub(point('index'+k)).normalize();
   for(const k of [1,2]){
    const hinge=dir(k).cross(axis).normalize();
    const bend=hinge.dot(dir(k).cross(dir(k+1)));
    assert.ok(bend>0&&bend<.4,side+' index bend '+k+' at '+frame);
   }
  }
  const corrected=rotations();
  correctTuriWalkFingers(bones);
  for(const [k,q] of corrected){
   if(!/handindex[23]$/.test(k))assert.ok(source.get(k).equals(q),k);
   assert.ok(bones.get(k).quaternion.equals(q),'paused sample drifted at '+k);
  }
 }
});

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

for (const side of ['left','right']) test('first-person '+side+' finger pose is independent of the previous animation clip',()=>{
 const {root,bones:raw}=turiBind();
 const bones=mapTuriHandAnatomy(raw);
 assert.ok(calibrateHumanoidFist(bones,side));
 const rest=new Map(Array.from(bones.values(),b=>[b,b.quaternion.clone()]));
 const joints=['thumb',...fingers].flatMap(finger=>[1,2,3].map(i=>bones.get(side+'hand'+finger+i)));
 poseHumanoidFist(root,bones,side,.8,rest);
 const expected=joints.map(joint=>joint.quaternion.clone());
 assert.ok(expected.every((q,i)=>q.angleTo(rest.get(joints[i]))>.01));
 for (const joint of joints) joint.rotateX(.47);
 root.updateMatrixWorld(true);
 poseHumanoidFist(root,bones,side,.8,rest);
 for (const [i,joint] of joints.entries()) assert.ok(joint.quaternion.angleTo(expected[i])<1e-6);
 poseHumanoidFist(root,bones,side,0,rest);
 for (const joint of joints) assert.ok(joint.quaternion.angleTo(rest.get(joint))<1e-6);
});

test('held hands release in order, respond to one shot and return to the calibrated bind without drift',()=>{
 const {bones:raw}=turiBind(selectedPlayerUrl()),bones=mapTuriHandAnatomy(raw);
 const rest=new Map([...bones.values()].map(b=>[b,b.quaternion.clone()]));
 for(const side of ['left','right']){
  assert.ok(calibrateHumanoidFist(bones,side));
  const angle=name=>{
   const b=bones.get(side+'hand'+name);
   return b.quaternion.angleTo(rest.get(b));
  };
  const pose=(release,age)=>assert.ok(poseTuriHeldHand(bones,side,rest,.7,release,release,age));
  pose(0,1);
  const index=angle('index1'),pinky=angle('pinky3');
  assert.ok(index>0 && pinky>0);
  if(side==='left'){
   pose(.4,1);
   assert.ok(angle('index1')/index<angle('pinky3')/pinky);
   pose(1,1);
   for(const name of fingers)for(let i=1;i<=3;i++)assert.ok(angle(name+i)<1e-6);
  }else{
   pose(0,.04);
   assert.ok(angle('index1')>index);
   assert.equal(angle('pinky3'),pinky);
   pose(1,1);
   assert.ok(angle('index1')<index*.2);
  }
  for(let i=0;i<90;i++)pose(0,.16);
  assert.equal(angle('index1'),index);
  assert.equal(angle('pinky3'),pinky);
  assert.ok(angle('')<1e-6);
 }
});
