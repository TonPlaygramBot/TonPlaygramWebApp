import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {groundCadence,turiGroundCadence} from '../webapp/src/games/tiranastreets-november/street-career/groundMotion.mjs';
import {normalizePlayableHuman} from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import {MOTOR} from '../webapp/src/games/tiranastreets-november/street-career/playerCore.mjs';

test('calibration rejects unrelated clip names and materially different clip durations',()=>{
 assert.equal(turiGroundCadence(3.1,'Walk',1.2),undefined);
 assert.equal(turiGroundCadence(6.2,'Run_Shoot',19/30),undefined);
 assert.equal(turiGroundCadence(6.2,'Run',NaN),undefined);
 assert.equal(turiGroundCadence(NaN,'Walk',31/30),.12);
 assert.equal(turiGroundCadence(20,'Walk',31/30),1.86);
 assert.equal(turiGroundCadence(20,'Run',19/30),1.72);
});

test('existing Turi toe tracks show lower contact drift at normal walk and run without editing the GLB',async()=>{
 const bytes=await readFile(new URL('../webapp/public/assets/tirana-streets/players/turi.glb',import.meta.url));
 const loader=new GLTFLoader();
 loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
 const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const wrapper=normalizePlayableHuman(gltf.scene);
 const spans={Walk:{speed:MOTOR.walk,contact:1.4601983,phases:[['Left',8,18],['Right',20,30]]},
   Run:{speed:MOTOR.run,contact:5.1054057,phases:[['Left',8,11],['Right',19,24]]}};
 for(const [name,{speed,contact,phases}] of Object.entries(spans)){
  const clip=gltf.animations.find(c=>c.name===name)?.clone();
  assert.ok(clip);
  // The real rig strips x/z hip translation before playback.
  for(const track of clip.tracks.filter(t=>/(?:hips|root).position/i.test(t.name))) {
   for(let i=0;i<track.values.length;i+=3){
    track.values[i]=track.values[0];track.values[i+2]=track.values[2];
   }
  }
  const mixer=new T.AnimationMixer(wrapper);
  mixer.clipAction(clip).play();
  const toeSpeeds=phases.map(([side,from,to])=>{
   const toe=gltf.scene.getObjectByName('mixamorig'+side+'ToeBase');
   assert.ok(toe);
   const at=step=>{
    mixer.setTime(step/24*clip.duration);
    wrapper.updateMatrixWorld(true);
    return toe.getWorldPosition(new T.Vector3());
   };
   const a=at(from),b=at(to);
   assert.ok(a.y<.07&&b.y<.07,'measure ground contact, not the high swing');
   return (a.z-b.z)/((to-from)/24*clip.duration);
  });
  mixer.stopAllAction();
  assert.ok(Math.abs((toeSpeeds[0]+toeSpeeds[1])/2-contact)<.004);
  const baseline=groundCadence(speed,name==='Run');
  const calibrated=turiGroundCadence(speed,name,clip.duration);
  assert.ok(calibrated>baseline);
  const drift=cadence=>toeSpeeds.reduce((sum,v)=>sum+Math.abs(speed-v*cadence),0)/toeSpeeds.length;
  assert.ok(drift(calibrated)<drift(baseline)*.30,`${name}: ${drift(baseline)} → ${drift(calibrated)} m/s`);
 }
});
