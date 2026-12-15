import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {stepOfficerMotion,returnStride} from '../webapp/src/games/tiranastreets-november/revolucion/officerMotion.mjs';
import {createCrowd,stepCrowd} from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import {fixedClock,tick} from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import {streetPose,sampleStreetPose} from '../webapp/src/games/tiranastreets-november/revolucion/ensemblePose.mjs';
import {startContact} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {createArcadePose} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';

function patrol() {
  const crowd=createCrowd(30,42,45,1,true);
  const [a,b]=crowd.agents, c=startContact(0,{z:-4});
  a.duel={};
  const pose=streetPose();
  const sample=(calm=false)=>sampleStreetPose(pose,a,crowd.agents,c,1,tick,calm);
  function walk(count,speed=0,side=0){
    while(count-->0) {
      a.vz=speed;
      a.vx=side;
      a.z+=speed*tick;
      a.x+=side*tick;
      stepOfficerMotion(a,c,tick);
    }
  }
  return {a,b,c,crowd,m:a.motion,sample,walk};
}

test('individual foot phase follows motion, resists warps and settles after sprinting',()=>{
  const {a,b,c,m,crowd,sample,walk}=patrol();
  assert.notEqual(m.cycle,b.motion.cycle);
  assert.equal(crowd.agents.at(-1).motion,undefined);
  assert.equal(createCrowd().agents[0].motion,undefined);
  const phase=m.cycle;
  walk(1,1);
  assert.ok(m.cycle>phase);
  walk(1,-1);
  assert.ok(Math.abs(m.cycle-phase)<1e-8);
  a.z+=11;
  walk(1);
  assert.ok(Math.abs(m.cycle-phase)<1e-8);
  walk(42,3.45);
  assert.ok(sample().sprint>.95);
  assert.equal(m.role,'run');
  const paused=structuredClone(m);
  stepOfficerMotion(a,c,0);
  assert.deepEqual(m,paused);
  assert.equal(sample(true).sprint,0);
  assert.deepEqual(m,paused);
  walk(6);
  assert.ok(sample().settle>.6);
  walk(55);
  assert.equal(sample().settle,0);
  assert.equal(m.cycle,paused.cycle);
  walk(25,0,-1.5);
  assert.ok(sample().lateral>.92);
  a.state='stumble';
  walk(1,1.4);
  assert.equal(m.stride,0);
  assert.equal(sample().gait,0);
  a.state='idle';
  walk(1);
  assert.ok(sample().settle>.9);
});

test('only the current owner turns to acknowledge a moving player, then unwinds the pose',()=>{
  const {a,b,c,m,sample}=patrol();
  const player={x:a.x-1,z:a.z+1};
  c.ownerId=a.id;
  c.risk=.4;
  for(let i=0;i<28;i++){
    stepOfficerMotion(a,c,tick,player);
    stepOfficerMotion(b,c,tick,player);
  }
  assert.equal(b.motion.tracking,false);
  assert.equal(a.yaw,Math.PI);
  assert.ok(Math.abs(sample().yaw-.75*Math.PI)<.01);
  const last=m.facing;
  c.ownerId=-1;
  c.risk=0;
  player.x+=4;
  stepOfficerMotion(a,c,tick,player);
  assert.equal(m.facing,last);
  assert.ok(sample().yaw<Math.PI);
  for(let i=0;i<60;i++) stepOfficerMotion(a,c,tick,player);
  assert.equal(m.tracking,false);
  assert.equal(sample().yaw,a.yaw);
});

test('a confirmed separation keeps the tracked heading while the release gesture owns the arms',()=>{
  const {a,c,sample}=patrol();
  const player={x:a.x-1,z:a.z+1};
  Object.assign(c,{ownerId:a.id,risk:.74});
  a.duel.reach=1;
  for (let i=0;i<30;i++) stepOfficerMotion(a,c,tick,player);
  const facing=sample().yaw;
  Object.assign(c,{ownerId:-1,releasedId:a.id,respite:1,risk:0});
  a.duel.reach=0;
  stepOfficerMotion(a,c,tick,player);
  assert.ok(Math.abs(sample().yaw-facing)<.01);
  assert.equal(sample().unwind,0,'do not add a second arm gesture');
  for (let i=0;i<60;i++) stepOfficerMotion(a,c,tick,player);
  assert.equal(sample().yaw,a.yaw);
});

for (const actor of ['ownerId','attendingId']) test(actor+' alone eases out of contact and only for an ordinary return',()=>{
  const {a,b,c,m,sample,walk}=patrol();
  const key=actor==='ownerId'?'risk':'marcherRisk';
  c[actor]=a.id;
  c[key]=.72;
  a.duel.reach=1;
  walk(12);
  assert.equal(m.role,'contact');
  c[actor]=-1;
  c[key]=a.duel.reach=0;
  walk(1);
  assert.equal(m.role,'release');
  assert.ok(sample().unwind>.9);
  assert.ok(returnStride(a,c)<.6);
  assert.equal(returnStride(b,c),1);
  a.dispersing=true;
  assert.equal(returnStride(a,c),1);
  a.dispersing=false;
  c[actor]=a.id;
  c[key]=.3;
  assert.equal(sample().unwind,0);
  assert.equal(returnStride(a,c),1);
  walk(1);
  assert.equal(m.role,'contact');
  c[actor]=-1;
  walk(52);
  assert.equal(sample().unwind,0);
  assert.equal(returnStride(a,c),1);
  a.stance=1;
  walk(34);
  assert.ok(sample().brace>.95);
  a.duel.stun=.26;
  walk(1);
  assert.equal(sample().brace,0);
  assert.equal(sample().unwind,0);
});

test('the real crowd grid advances the same officer motion history at 30/60/120 Hz',()=>{
  function replay(hz){
    const {crowd,m}=patrol();
    const frame={mode:'free',player:{x:0,z:0,vx:0,vz:0},trucks:[],time:0,focus:{x:0,z:-25},stage:0,
      hazards:[],event:'gather',tension:40};
    const clock=fixedClock();
    for(let i=0;i<hz;i++)clock(1/hz,dt=>{
      frame.time+=dt;
      stepCrowd(crowd,frame,dt);
    });
    assert.ok(m.stride>.1);
    return crowd.agents.filter(a=>a.motion).map(a=>a.motion);
  }
  assert.deepEqual(replay(30),replay(60));
  assert.deepEqual(replay(30),replay(120));
});

for (const model of ['fnsh','shqiponja']) test(model+' runs, leans into turns and plants its weight on the actual skeleton', async()=>{
  const path='../webapp/public/assets/tirana-streets/albanian-forces/glb/'+model+'_officer.glb';
  const bytes=await readFile(new URL(path,import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const actor=new T.Group();
  actor.add(scene);
  scene.rotation.y=Math.PI;
  actor.rotation.y=-.7;
  actor.position.set(-8,.42,12);
  const shield=model==='fnsh'?new T.Group():undefined;
  if (shield) actor.add(shield);
  const mixer=new T.AnimationMixer(scene);
  const clip=T.AnimationClip.findByName(animations,'Walk');
  mixer.clipAction(clip).play();
  const rig=createArcadePose(actor,scene,'police',shield);
  const read=name=>actor.worldToLocal(scene.getObjectByName(name).getWorldPosition(new T.Vector3()));
  const {a,c,m,sample,walk}=patrol();
  walk(42,3.5);
  const pose=(t,calm=false)=>{
    rig.restore();
    m.cycle=t;
    mixer.setTime(t*clip.duration);
    rig.arcade(a.duel,calm,c,a.id,sample(calm));
    return ['footR','footL','wristR','head'].map(read);
  };
  // Test the material vertices as well as the ankle. The toe rotates
  // below the ankle during the original animation's longest extension.
  const boots=[];
  scene.traverse(mesh=>{
    if (mesh.isSkinnedMesh && mesh.material.name.toLowerCase().includes('boot')) boots.push(mesh);
  });
  assert.ok(boots.length);
  const v=new T.Vector3();
  for(let k=0;k<16;k++) {
    pose(k/16);
    actor.updateMatrixWorld(true);
    let lowest=Infinity;
    for(const mesh of boots) {
      mesh.skeleton.update();
      for(let j=0;j<mesh.geometry.attributes.position.count;j++) {
        mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld);
        lowest=Math.min(lowest,v.y-actor.position.y);
      }
    }
    assert.ok(lowest>-.02 && lowest<.025,'phase '+k+' minimum sole clearance '+lowest);
  }
  const first=pose(0);
  const rest=pose(0,true);
  assert.ok(first[0].y-first[1].y>.13);
  assert.ok(Math.abs(first[1].y-.094)<.03);
  assert.ok(first[3].z<rest[3].z-.06);
  const next=pose(.5);
  assert.ok(next[1].y-next[0].y>.13);
  assert.ok(Math.abs(next[0].y-.094)<.03);
  assert.ok(pose(.25)[2].distanceTo(pose(.75)[2])>.12);
  pose(0).forEach((v,i)=>assert.ok(v.distanceTo(first[i])<1e-6));
  m.pivot=.93;
  assert.ok(pose(0)[3].distanceTo(first[3])>.02);
  a.stance=a.duel.guard=1;
  walk(36);
  const supported=pose(0);
  assert.ok(supported[3].y<rest[3].y-.05);
  assert.ok(supported[0].distanceTo(rest[0])<.06);
  assert.ok(supported[1].distanceTo(rest[1])<.06);
});
