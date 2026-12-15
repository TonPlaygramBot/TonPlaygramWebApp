import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {AnimationMixer,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {createTuriPosture} from './turiPosture.mjs';
import {easeTuriWristTarget,poseTuriMelee,sampleTuriPunch} from './turiMeleePresentation.mjs';

const contact=.16/.42;
test('the established contact tick aligns with each donor punch extension',()=>{
 const jab=sampleTuriPunch(contact,contact,false),cross=sampleTuriPunch(contact,contact,true);
 assert.ok(jab.left[2]>.60 && jab.left[2]-jab.right[2]>.4);
 assert.ok(cross.right[2]>.60 && cross.right[2]-cross.left[2]>.32);
 for(const [right,hand] of [[false,'left'],[true,'right']]){
  const apex=sampleTuriPunch(contact,contact,right)[hand][2];
  for(let i=0;i<=120;i++) assert.ok(sampleTuriPunch(i/120,contact,right)[hand][2]<=apex+1e-8);
 }
});
test('authored motion is bounded, ease-blended and rejects invalid timing',()=>{
 for(const right of [true,false]){
  assert.equal(sampleTuriPunch(0,contact,right).weight,0);
  assert.equal(sampleTuriPunch(1,contact,right).weight,0);
  for(let i=0;i<=120;i++){
   const p=sampleTuriPunch(i/120,contact,right);
   for(const wrist of [p.left,p.right])assert.ok(wrist.every(Number.isFinite)&&wrist[2]>=.105&&wrist[2]<=.72);
   assert.ok(p.weight>=0&&p.weight<=1);
  }
 }
 assert.equal(sampleTuriPunch(NaN,contact,true),null);
 assert.equal(sampleTuriPunch(.2,0,false),null);
 assert.equal(sampleTuriPunch(.2,1,false),null);
});

async function hija(clip='Idle'){
 const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb',import.meta.url));
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new Texture()}));
 const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const root=normalizePlayableHuman(scene),bones=humanoidBones(root);
 const mixer=new AnimationMixer(root),posture=createTuriPosture(root);
 root.position.set(3,.25,-5);
 root.rotation.y=.81;
 mixer.clipAction(animations.find(a=>a.name===clip)).play();
 const position=name=>bones.get(name).getWorldPosition(new Vector3());
 return {root,bones,mixer,posture,position};
}

for(const clip of ['Idle','Walk'])test(`Hija blends both legs from ${clip}, preserves the support boot and recovers on the clip`,async()=>{
 const {root,bones,mixer,posture,position}=await hija(clip);
 const dt=.68/41,marker=.27/.68;
 const saved=Array.from(bones.values(),bone=>({bone,q:bone.quaternion.clone()}));
 for(const right of [true,false]){
  const side=right?'right':'left',support=right?'left':'right';
  mixer.update(.43);
  let previous=position(side+'foot'),knee=bones.get(side+'leg').quaternion.clone();
  for(let i=0;i<=41;i++){
   mixer.update(dt);
   for(const {bone,q} of saved)q.copy(bone.quaternion);
   const ankle=position(side+'foot'),boot=position(support+'toebase'),hips=position('hips');
   const phase=i/41;
   poseTuriMelee(root,bones,'kick',phase,marker,right,dt,posture);
   const shown=position(side+'foot');
   assert.ok(position(support+'toebase').distanceTo(boot)<1e-6);
   assert.ok(position('hips').distanceTo(hips)<1e-6);
   if(i===0||i===41)assert.ok(ankle.distanceTo(shown)<1e-6);
   if(i===1)assert.ok(previous.distanceTo(shown)<(clip==='Idle' ? .05 : .08));
   assert.ok(previous.distanceTo(shown)<.17,'no one-frame ankle jump');
   assert.ok(knee.angleTo(bones.get(side+'leg').quaternion)<.40,'continuous knee turn');
   if(i===Math.round(41*marker))assert.ok(shown.y-ankle.y>.48);
   if(i===12){
    // The renderer restores clip samples on the spine and bind poses on
    // the legs before a zero-delta render. Replaying it must be idempotent.
    for(const {bone,q} of saved)bone.quaternion.copy(q);
    bones.get(side+'leg').quaternion.identity();
    poseTuriMelee(root,bones,'kick',phase,marker,right,0,posture);
    assert.ok(position(side+'foot').distanceTo(shown)<1e-6);
   }
   previous=shown;
   knee.copy(bones.get(side+'leg').quaternion);
   for(const {bone,q} of saved)bone.quaternion.copy(q);
  }
 }
});

test('boxing follows the authored wrist curves with a soft elbow limit and stationary feet',async()=>{
 const {root,bones,mixer,posture,position}=await hija();
 mixer.update(.61);
 const rest=Array.from(bones.values(),bone=>[bone,bone.quaternion.clone()]);
 const chest=position('spine2'),left=position('leftfoot'),right=position('rightfoot');
 for(const side of ['left','right']){
  const mirror=side==='right';
  poseTuriMelee(root,bones,'punch',contact,contact,mirror,1/60,posture);
  assert.ok(position('spine2').distanceTo(chest)>.02);
  assert.ok(position('leftfoot').distanceTo(left)<1e-6);
  assert.ok(position('rightfoot').distanceTo(right)<1e-6);
  const shoulder=position(side+'arm'),elbow=position(side+'forearm');
  const size=shoulder.distanceTo(elbow)+elbow.distanceTo(position(side+'hand'));
  const target=shoulder.clone().add(new Vector3(0,0,size*1.3));
  easeTuriWristTarget(bones,side,target);
  assert.ok(shoulder.distanceTo(target)<size*.98 && shoulder.distanceTo(target)>size*.95);
  let previous=sampleTuriPunch(0,contact,mirror)[side];
  for(let i=1;i<=25;i++){
   const point=sampleTuriPunch(i/25,contact,mirror)[side];
   assert.ok(Math.abs(point[2]-previous[2])<.105,'no abrupt donor frame');
   previous=point;
  }
  for(const [bone,q] of rest)bone.quaternion.copy(q);
 }
});
