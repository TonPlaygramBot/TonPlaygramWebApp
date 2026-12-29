import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { fixedClock,tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { createCrowd,stepCrowd } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { marcherGait,stepMarcherGait } from '../webapp/src/games/tiranastreets-november/revolucion/marcherGait.mjs';
import { marcherClips } from '../webapp/src/games/tiranastreets-november/revolucion/marcherClips.ts';
import { streetPose,sampleStreetPose } from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';

test('the crowd clock owns civilian footsteps at every render rate, even off camera',()=>{
  function sample(hz) {
    const clock=fixedClock();
    const crowd=createCrowd(30,42,40,1,true);
    const a=crowd.agents.find(b=>b.side>0 && !b.helper && !b.baySide);
    const initial=a.gait.cycle;
    const frame={mode:'free',player:{x:0,z:1,vx:0,vz:0},camera:{x:0,z:-60},
      trucks:[],time:0,focus:{x:0,z:-14},stage:0,hazards:[],event:'march',tension:40};
    for (let i=0;i<hz;i++) clock(1/hz,dt=>{
      frame.time+=dt;
      stepCrowd(crowd,frame,dt);
    });
    assert.notEqual(a.gait.cycle,initial);
    assert.equal(a.gait.x,a.x);
    assert.equal(a.gait.z,a.z);
    assert.ok(a.gait.stride>0);
    return a.gait;
  }
  const base=sample(60);
  for (const hz of [24,30,90,120]) assert.deepEqual(sample(hz),base);
});

test('a stopped or obstructed marcher settles without stepping, resets on a warp and can back up',()=>{
  const a={x:0,z:0,yaw:0,vx:0,vz:-3,gait:marcherGait(3,0,0)};
  const g=a.gait;
  for (let i=0;i<48;i++) {
    a.z+=a.vz*tick;
    stepMarcherGait(a,tick);
  }
  assert.ok(g.run>.99 && g.stride>.99);
  const paused=structuredClone(g);
  stepMarcherGait(a,0);
  assert.deepEqual(g,paused);
  for (let i=0;i<42;i++) stepMarcherGait(a,tick);
  assert.equal(g.cycle,paused.cycle);
  assert.equal(g.stride,0);
  assert.equal(g.run,0);
  a.z+=20;
  stepMarcherGait(a,tick);
  assert.equal(g.cycle,paused.cycle);
  a.vz=1.8;
  a.z+=a.vz*tick;
  stepMarcherGait(a,tick);
  assert.ok(Math.abs((1+paused.cycle-g.cycle)%1-tick)<1e-8);
  const before=g.cycle;
  a.state='recover';
  a.z+=a.vz*tick;
  stepMarcherGait(a,tick);
  assert.equal(g.stride,0);
  assert.equal(g.cycle,before);
});

test('the gaze leads a turn across the yaw seam, gives way to a passing glance and respects reduced motion',()=>{
  const crowd=createCrowd(30,42,40,1,true);
  const a=crowd.agents.find(a=>a.side>0 && !a.helper);
  const cue=streetPose();
  const sample=calm=>sampleStreetPose(cue,a,crowd.agents,null,1,tick,calm);
  a.vx=1.5;
  for (let i=0;i<25;i++) {
    a.yaw=i%2 ? -Math.PI+.001 : Math.PI-.001;
    a.x+=a.vx*tick;
    stepMarcherGait(a,tick);
  }
  sample(false);
  assert.ok(cue.glance>.4 && cue.lean<-.3);
  const before=structuredClone(a.gait);
  sample(true);
  assert.equal(cue.glance,0);
  assert.equal(cue.lean,0);
  assert.deepEqual(a.gait,before);
  Object.assign(a.passing,{remaining:.32,glance:-.44,lean:.35});
  for (let i=0;i<36;i++) {
    a.x+=a.vx*tick;
    stepMarcherGait(a,tick);
  }
  sample(false);
  assert.equal(cue.glance,-.44);
  assert.equal(cue.lean,.35);
});

test('actual city-civilian.glb walk and run keep the same foot planted while blending and after rig reuse',async()=>{
  const bytes=await readFile(new URL('../webapp/public/assets/tirana-streets/living/city-civilian.glb',import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const rig=gltf.scene;
  rig.rotation.y=Math.PI;
  const mixer=new T.AnimationMixer(rig);
  const [idle,walk,run]=['Idle','Walk','Run'].map(name=>T.AnimationClip.findByName(gltf.animations,name));
  assert.ok(run);
  const sample=marcherClips(mixer,idle,walk,run);
  for (const foot of ['FootL','FootR']) {
    const shoe=rig.getObjectByName(foot);
    const phase=foot==='FootL' ? .12 : .62;
    for (const sprint of [0,.5,1]) {
      sample(1,1,phase,sprint);
      const from=shoe.getWorldPosition(new T.Vector3());
      sample(93,1,phase+.15,sprint);
      const to=shoe.getWorldPosition(new T.Vector3());
      const drift=to.z-from.z-(1.8+.6*sprint)*.15;
      assert.ok(Math.abs(drift)<.04,foot+' slipped '+drift+' m');
      assert.ok(from.y<.04 && to.y<.04,'same foot supports the body during the transition');
      sample(62,0);
      sample(19,1,phase,sprint);
      assert.ok(from.distanceTo(shoe.getWorldPosition(new T.Vector3()))<1e-6);
    }
  }
  sample(5,1);
  assert.equal(mixer.existingAction(run).getEffectiveWeight(),0);
  assert.equal(mixer.existingAction(walk).getEffectiveWeight(),1);
  mixer.stopAllAction();
  mixer.uncacheRoot(rig);
});
