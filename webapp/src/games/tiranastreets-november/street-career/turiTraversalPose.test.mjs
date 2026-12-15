import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {AnimationMixer,MeshStandardMaterial,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {TuriJumpPresentation} from './turiJumpPresentation.mjs';
import {TuriVaultPresentation} from './turiVaultPresentation.mjs';

const sides=['left','right'];
async function rig(file){
  globalThis.self??=globalThis;
  const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/'+file+'.glb',import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'skipImages',loadMaterial:()=>Promise.resolve(new MeshStandardMaterial())}));
  const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const root=normalizePlayableHuman(scene),bones=humanoidBones(root);
  root.rotation.y=-1.45;root.position.set(35,1.1,-9);
  const point=key=>root.worldToLocal(bones.get(key).getWorldPosition(new Vector3()));
  const feet=()=>sides.map(side=>point(side+'foot'));
  const mixer=new AnimationMixer(root);
  const restFeet=new Map(sides.map(side=>[side,point(side+'foot')]));
  const rest=new Map([...bones.values()].map(b=>[b,b.quaternion.clone()]));
  const reset=()=>{for(const [bone,q] of rest)bone.quaternion.copy(q);};
  // The actual playback adapter keeps horizontal travel on the motor.
  for(const clip of animations)for(const track of clip.tracks){
    if(!/hips\.position/i.test(track.name))continue;
    for(let i=3;i<track.values.length;i+=3){
      track.values[i]=track.values[0];
      track.values[i+2]=track.values[2];
    }
  }
  function sample(name,phase){
    mixer.stopAllAction();reset();
    const clip=animations.find(c=>c.name===name);
    const action=mixer.clipAction(clip).play();mixer.setTime(phase*clip.duration);
    return action;
  }
  function leaveStride(action){
    action.fadeOut(.18);
    mixer.clipAction(animations.find(c=>c.name==='Idle')).reset().fadeIn(.18).play();
  }
  return {root,bones,feet,restFeet,reset,point,sample,mixer,leaveStride};
}

for(const file of ['turi-b-hija-c99d2b79','turi'])test(file+' keeps the last stride, reaches for contact and clears a low vault',async()=>{
  const {root,bones,feet,restFeet,reset,point,sample,mixer,leaveStride}=await rig(file);
  const origin=root.position.clone(),orientation=root.quaternion.clone(),scale=root.scale.clone();
  const dt=1/60;
  const startHeight=i=>restFeet.get(sides[i]).y;
  const jump=(speed,phase)=>{
    const stride=sample(speed>4?'Run':'Walk',phase);
    const presenter=new TuriJumpPresentation(root,bones,restFeet);
    const start=feet(),front=start[0].z>start[1].z?0:1;
    presenter.update(true,true,0,dt,speed);
    leaveStride(stride);
    let spread=0;
    for(let i=1;i<=36;i++){
      reset();mixer.update(dt);
      const landed=i===36;
      const clipPose=i===18?[...bones.values()].map(b=>[b,b.quaternion.clone()]):null;
      presenter.update(true,landed,landed?0:6.2-21*i*dt,dt,0);
      const pose=feet();
      if(i===1)assert.ok(pose.every((p,j)=>p.distanceTo(start[j])<.095));
      if(clipPose){
        spread=pose[front].z-pose[1-front].z;
        // FirstPersonBody restores the unmodified mixer sample on pause.
        for(let frame=0;frame<10;frame++){
          for(const [bone,q] of clipPose)bone.quaternion.copy(q);
          presenter.update(true,false,6.2-21*i*dt,0,0);
          assert.ok(feet().every((v,j)=>v.distanceTo(pose[j])<1e-6));
        }
      }
      if(i>=34)assert.ok(Math.abs(pose[front].y-startHeight(front))<.035);
    }
    for(let i=0;i<4;i++){
      reset();mixer.update(dt);presenter.update(true,true,0,dt,speed);
      assert.ok(Math.min(...feet().map(v=>v.y))<.19,'support ankle stays down on landing');
    }
    reset();const before=feet();
    presenter.update(false,false,2,dt,speed);
    presenter.update(true,false,-2,dt,speed);
    assert.ok(feet().every((v,i)=>v.distanceTo(before[i])<1e-7));
    return spread;
  };
  const walk=jump(3.1,.18),run=jump(6.2,.18),mirror=jump(6.2,.68);
  assert.ok(walk>.1 && run>walk+.12 && mirror>walk+.12);

  const action=Object.freeze({kind:'vault',start:0,duration:.5});
  function vault(speed){
    const presenter=new TuriVaultPresentation(root,bones);
    let previous,peak=0;
    for(let i=0;i<=30;i++){
      sample('Idle',i/240);
      const hands=sides.map(side=>point(side+'hand'));
      assert.equal(presenter.update(action,i*dt,false,i===0?speed:0),i>0&&i<30);
      assert.ok(hands.every((v,j)=>point(sides[j]+'hand').distanceTo(v)<1e-6));
      const now=feet();
      if(previous)assert.ok(now.every((v,j)=>v.distanceTo(previous[j])<.14));
      previous=now;
      peak=Math.max(peak,...now.map(v=>v.y));
    }
    return peak;
  }
  const step=vault(3.1),clear=vault(6.2);
  assert.ok(clear>step+.02 && clear<.65);
  assert.ok(root.position.equals(origin)&&root.quaternion.equals(orientation)&&root.scale.equals(scale));
  assert.ok([...bones.values()].every(b=>b.quaternion.toArray().every(Number.isFinite)));
});
