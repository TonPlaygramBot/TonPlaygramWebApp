import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {AnimationMixer,Bone,Group,MeshStandardMaterial,Quaternion,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {humanoidBones} from './humanoidRig.mjs';
import {TuriLookImpact} from './turiLookImpact.mjs';
import {createTuriPosture,mapTuriBody} from './turiPosture.mjs';

async function player(file){
  globalThis.self??=globalThis;
  const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/'+file+'.glb',import.meta.url));
  // Exercise the real skin, Meshopt data and animation clips without a canvas.
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(parser=>({name:'testGeometryOnly',loadMaterial(index){
    return Promise.resolve(new MeshStandardMaterial({name:parser.json.materials[index].name}));
  }}));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
}

const degrees=180/Math.PI;
const twist=q=>Math.abs(2*Math.atan2(q.y*Math.sign(q.w),Math.abs(q.w)))*degrees;
const pose=body=>[body.head,body.neck,body.chest,body.spine1,body.spine].map(b=>b.quaternion.toArray());
const world=bone=>bone.getWorldPosition(new Vector3());
const skull=body=>twist(body.head.quaternion.clone().multiply(body.headRestInverse));
const chest=body=>twist(body.chest.getWorldQuaternion(new Quaternion()).multiply(body.chestRestInverse));
const turns=body=>twist(body.neckRestInverse.clone().multiply(body.neck.quaternion)
  .multiply(body.head.quaternion).multiply(body.headRestInverse));

test('a backward stride holds one shoulder across the yaw seam and releases the gaze on a cut',()=>{
  for(const sign of [-1,1])for(const hz of [30,60,120]){
    const root=new Group(),neck=new Bone(),head=new Bone(),front=new Bone();
    root.add(neck);neck.add(head);head.add(front);
    front.position.z=.12;
    const look=new TuriLookImpact(root,new Map([['neck',neck],['head',head],['headfront',front]]));
    const sample=(yaw,enabled=true)=>{
      head.quaternion.identity();neck.quaternion.identity();
      look.update({enabled,bodyYaw:0,lookYaw:yaw,lookPitch:1.3,time:1,dt:1/hz,lastDamage:-10});
      const forward=world(front).sub(world(head)).normalize();
      return {yaw:Math.atan2(forward.x,forward.z),pitch:Math.asin(forward.y)};
    };
    for(let i=0;i<hz;i++){
      const frame=sample(sign*(Math.PI+(i%2?.02:-.02)));
      if(i>hz/2){
        assert.ok(frame.yaw*sign>.91);
        assert.ok(frame.pitch>.30&&frame.pitch<.32);
      }
    }
    for(let i=0;i<hz/2;i++)sample(-2.6*sign);
    assert.ok(sample(-2.6*sign).yaw*sign<-.91);
    assert.deepEqual(sample(0,false),{yaw:0,pitch:0});
  }
});

for(const file of ['turi-b-hija-c99d2b79','turi'])test(file+' maps the actual skeleton and eases the extreme Idle scan',async()=>{
  const {scene,animations}=await player(file);
  const root=clone(scene),bones=humanoidBones(root);
  // A duplicate name outside the skin must not take over the neck.
  const prop=new Bone();prop.name='mixamorigHead';root.add(prop);
  const body=mapTuriBody(root);
  assert.equal(body.head,bones.get('head'));
  assert.equal(body.head.parent,body.neck);
  for(const side of ['left','right']){
    const limb=body[side];
    assert.equal(limb.shoulder.parent,limb.clavicle);
    assert.equal(limb.wrist.parent,limb.elbow);
    assert.equal(limb.hip.parent,body.hips);
    assert.equal(limb.ankle.parent,limb.knee);
    assert.equal(limb.toes.parent,limb.ankle);
  }
  const mixer=new AnimationMixer(root),posture=createTuriPosture(root);
  const idle=mixer.clipAction(animations.find(c=>c.name==='Idle')).play();
  mixer.setTime(1.30);
  const pivot=world(body.head),chestBefore=body.chest.quaternion.clone();
  assert.ok(skull(body)>51 && turns(body)>55);
  posture.settleNeck();
  assert.ok(skull(body)<39 && turns(body)<50 && turns(body)>45);
  assert.ok(world(body.head).distanceTo(pivot)<1e-6);
  assert.ok(body.chest.quaternion.equals(chestBefore));
  const held=pose(body);
  for(let i=0;i<60;i++){mixer.update(0);posture.settleNeck();}
  assert.deepEqual(pose(body),held);

  mixer.setTime(2.50);
  const feet=[body.left.ankle,body.right.ankle,body.left.knee,body.right.knee,body.hips];
  const lower=feet.map(world),raw=pose(body);
  assert.ok(chest(body)>90);
  posture.steadyTorso(1);
  assert.ok(chest(body)<46 && chest(body)>40);
  const steady=pose(body);
  for(let i=0;i<60;i++){mixer.update(0);posture.steadyTorso(1);}
  assert.deepEqual(pose(body),steady);
  for(const [i,bone] of feet.entries())assert.ok(world(bone).equals(lower[i]));
  posture.steadyTorso(.5);
  assert.ok(chest(body)>60&&chest(body)<75);
  posture.steadyTorso(0);
  assert.deepEqual(pose(body),raw);
  idle.stop();

  for(const clip of animations.filter(c=>c.name==='Walk'||c.name==='Run')){
    const action=mixer.clipAction(clip).play();
    for(let i=0;i<48;i++){
      mixer.setTime(clip.duration*i/48);
      const original=pose(body);
      posture.settleNeck();posture.steadyTorso(0);
      assert.deepEqual(pose(body),original);
    }
    action.stop();
  }
  idle.play();
  mixer.setTime(1.30);
  const glance=new TuriLookImpact(root,bones);
  glance.update({enabled:true,bodyYaw:0,lookYaw:1,time:1.3,dt:.1,lastDamage:-100});
  assert.ok(turns(body)<53);
  root.add(scene);
  assert.equal(mapTuriBody(root),undefined);
  root.remove(scene);
  const source=bones.get('leftarm');
  source.parent.remove(source);
  assert.equal(mapTuriBody(root),undefined);
});

test('unrelated and retired models never opt into the overlay',async()=>{
  assert.equal(createTuriPosture(new Bone()),undefined);
  const {scene}=await player('turi-b-black-f529e557');
  assert.equal(createTuriPosture(scene),undefined);
});
