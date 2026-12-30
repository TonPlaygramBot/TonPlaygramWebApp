import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {Box3,Group,Quaternion,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {HumanoidAnimation} from './humanoidAnimation.mjs';

async function citizen(seed=0){
  const data=await readFile(new URL('../../../../public/assets/tirana-streets/population/citizen-2.glb',import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new Texture()}));
  const {scene,animations}=await loader.parseAsync(Uint8Array.from(data).buffer,'');
  const root=new Group(),offset=new Group(),box=new Box3().setFromObject(scene);
  const scale=1.76/(box.max.y-box.min.y);
  offset.scale.setScalar(scale);
  offset.position.y=-box.min.y*scale;
  root.add(offset);offset.add(scene);
  const pose=new HumanoidAnimation(root,scene,animations,seed);
  const npc=Object.freeze({health:100,kind:'civilian',motion:'walk',anim:'walk'});
  const point=name=>root.worldToLocal(scene.getObjectByName(name).getWorldPosition(new Vector3()));
  const headYaw=()=>{
    const world=scene.getObjectByName('Head').getWorldQuaternion(new Quaternion());
    const front=new Vector3(0,0,1).applyQuaternion(world).applyQuaternion(root.quaternion.clone().invert());
    return Math.atan2(front.x,front.z);
  };
  let time=0;
  function frame(speed,dt,yaw=0,snap=false,calm=false,actor=npc){
    time+=dt;root.rotation.y=yaw;
    pose.pedestrianTravel(speed*dt,snap,calm);
    pose.update(actor,time,dt,speed);
  }
  return {root,scene,pose,frame,point,headYaw,npc};
}

test('Career pedestrians keep identical poses with fewer parent matrix updates on level paving',async()=>{
  const reference=await citizen(127),career=await citizen(127);
  const level=()=>0;
  for(const actor of [reference,career]){
    const {root,pose}=actor;
    root.scale.setScalar(.97);
    // A rig may include an intermediate joint. That arm must still use
    // independent queries even when the other three limbs are direct.
    const hand=pose.rigs[0].bones.get('lefthand'),extra=new Group();
    hand.parent.add(extra);
    extra.add(hand);
    const refresh=root.updateWorldMatrix;
    actor.visits=0;
    root.updateWorldMatrix=function(parents,children){
      actor.visits++;
      return refresh.call(this,parents,children);
    };
  }
  for(let i=0;i<90;i++){
    const dt=i===45?0:1/60,speed=i<60?1.4:0;
    for(const actor of [reference,career]){
      const {root,pose,npc}=actor;
      root.position.set(i*.015,0,i<75?2:24);
      root.rotation.y=Math.sin(i/30);
      pose.pedestrianTravel(speed*dt,i===0||i===75);
      pose.update(npc,i/60,dt,speed,undefined,undefined,actor===career?level:undefined);
      root.updateMatrixWorld(true);
    }
    for(const [name,bone] of reference.pose.rigs[0].bones){
      assert.deepEqual(career.pose.rigs[0].bones.get(name).matrixWorld.elements,bone.matrixWorld.elements,name);
    }
  }
  assert.ok(career.visits<reference.visits*.65,`root updates ${career.visits} vs ${reference.visits}`);
  career.pose.dispose();
  reference.pose.dispose();
});

test('ordinary citizens lead turns across the yaw seam, then steady their gaze',async()=>{
  for(const hz of [10,30,60,120]){
    const {pose,frame,headYaw,npc}=await citizen(733);
    const dt=1/hz;
    for(const sign of [-1,1]){
      const start=sign*(Math.PI-.3);
      frame(1.4,dt,start,true);
      for(let i=0;i<hz;i++)frame(1.4,dt,start);
      assert.ok(Math.abs(headYaw())<.025);
      for(let i=1;i<=hz*.3;i++){
        const angle=start+sign*3*i*dt;
        frame(1.4,dt,Math.atan2(Math.sin(angle),Math.cos(angle)));
      }
      assert.ok(headYaw()*sign>.23&&headYaw()*sign<.30);
      const held=headYaw();
      frame(1.4,0,start+sign*.9);
      assert.ok(Math.abs(headYaw()-held)<1e-5);
      for(let i=0;i<hz;i++)frame(1.4,dt,start+sign*.9);
      assert.ok(Math.abs(headYaw())<.025);
      frame(1.4,dt,0,true);
      assert.ok(Math.abs(headYaw())<.025,'teleport has no turn impulse');
      frame(1.4,dt,1,false,true);
      assert.ok(Math.abs(headYaw())<1e-4,'reduced motion suppresses the turn');
      frame(1.4,dt,1.3,false,false,{...npc,anim:'hit'});
      assert.ok(Math.abs(headYaw())<1e-4,'hit owns the pose');
    }
    pose.dispose();
  }
});

test('the real citizen shifts weight over stationary shoes and eases wrists through a blocked stop',async()=>{
  for(const hz of [30,60,120]){
    const {pose,frame,point}=await citizen();
    const dt=1/hz,hips=[],neck=[];
    frame(0,dt);
    const foot=point('LeftFoot');
    for(let i=0;i<hz;i++){
      frame(0,dt);
      hips.push(point('Hips').x);neck.push(point('Neck').z);
      assert.ok(point('LeftFoot').distanceTo(foot)<1e-5);
    }
    const travel=values=>Math.max(...values)-Math.min(...values);
    assert.ok(travel(hips)>.007&&travel(hips)<.014);
    assert.ok(travel(neck)>.004&&travel(neck)<.01);
    let last=point('RightHand'),peak=0;
    for(let i=1;i<=hz*2;i++){
      const speed=i<hz*1.5?1.4:0;
      frame(speed,dt);
      const wrist=point('RightHand');
      peak=Math.max(peak,wrist.distanceTo(last));
      if(i===hz){
        for(let j=0;j<8;j++)frame(speed,0);
        assert.ok(point('RightHand').distanceTo(wrist)<1e-6,'no wrist jump when paused');
      }
      last=wrist;
    }
    assert.ok(peak<3.2*dt,'largest wrist jump was '+peak+' m');
    pose.dispose();
  }
});

for(const ramp of [false,true])for(const hz of [30,60,120])test(`stance drift during start, 90° turn and stop at ${hz} Hz, ramp=${ramp}`,async t=>{
  const height=ramp?((x,z)=>Math.min(.23,Math.max(.115,.115+z*.09))):undefined;
  const {root,scene,pose,npc}=await citizen(127);
  const dt=1/hz, feet=['LeftFoot','RightFoot'].map(name=>scene.getObjectByName(name));
  let prev=[],yaw=0,was=-1;
  const slip=[0,0,0],peak=[0,0,0],counts=[0,0,0];
  for(let i=0;i<=hz*3;i++){
    const t=i*dt, section=Math.min(2,Math.floor(t));
    const speed=1.4*Math.min(1,t/.45,Math.max(0,(2.45-t)/.45));
    if(t>1&&t<=2)yaw+=.5*Math.PI*dt;
    root.rotation.y=yaw;
    root.position.x+=Math.sin(yaw)*speed*dt;
    root.position.z+=Math.cos(yaw)*speed*dt;
    pose.pedestrianTravel(speed*dt,!i,false);
    pose.update(npc,t,dt,speed,undefined,undefined,height);
    const next=feet.map(b=>b.getWorldPosition(new Vector3()));
    const stance=pose.walkPhase<.5?0:1;
    if(stance===was){
      const a=next[stance],b=prev[stance],d=Math.hypot(a.x-b.x,a.z-b.z);
      counts[section]++;slip[section]+=d;peak[section]=Math.max(peak[section],d);
    }
    was=stance;prev=next;
  }
  // Compare the horizontal movement of the supporting ankle only across
  // consecutive stance frames. Never count the swing or transfer of support.
  assert.ok(counts.every(n=>n>=hz-4));
  assert.ok(slip[0]<.045&&slip[1]<.025&&slip[2]<.015,JSON.stringify({hz,slip}));
  assert.ok(peak.every(n=>n*hz<.37),JSON.stringify({hz,peak}));
  t.diagnostic('Total supporting ankle drift in mm, start / turn / stop: '+slip.map(x=>(x*1000).toFixed(1)).join(' / '));
  const phase=pose.walkPhase;
  root.position.x+=20;pose.pedestrianTravel(0,true);
  pose.update(npc,4,dt,0);
  assert.equal(pose.walkPhase,phase);
  for(const [i,foot] of feet.entries()){
    const local=root.worldToLocal(foot.getWorldPosition(new Vector3()));
    const rest=pose.rigs[0].feet.get(i?'right':'left');
    assert.ok(Math.hypot(local.x-rest.x,local.z-rest.z)<.001);
  }
  pose.dispose();
});

// Fit the same sloping pavement triangles that the renderer exposes. The
// ankle is the sole datum plus the rig's measured bind height.
test('both shoes follow the heel-to-toe grade in either direction and across the slope',async()=>{
  const {root,scene,pose,npc}=await citizen(127);
  const {topAt}=await import('../../tirana-neighbourhood/raisedPaving.ts');
  const {BufferGeometry,Float32BufferAttribute,Uint8BufferAttribute}=await import('three');
  const pavement=new BufferGeometry();
  pavement.setAttribute('position',new Float32BufferAttribute([
    -.5,.12,-.5, -.5,.12,.5, .5,.22,-.5, .5,.22,-.5, -.5,.12,.5, .5,.22,.5
  ],3));
  pavement.setAttribute('corridorMaterial',new Uint8BufferAttribute([32,32,32,32,32,32],1));
  const feet=['LeftFoot','RightFoot'].map(name=>scene.getObjectByName(name));
  const bind=feet.map(foot=>foot.getWorldQuaternion(new Quaternion()).invert());
  const rest=feet.map(foot=>foot.getWorldPosition(new Vector3()).y);
  let probes=0;
  const height=(x,z)=>{probes++;return topAt(pavement,x,z);};
  for(const yaw of [0,Math.PI/2,-Math.PI/2]){
    root.rotation.y=yaw;
    pose.pedestrianTravel(0,true);
    pose.update(npc,0,1/60,0,undefined,undefined,height);
    for(const [i,foot] of feet.entries()){
      const p=foot.getWorldPosition(new Vector3());
      const rotation=foot.getWorldQuaternion(new Quaternion()).multiply(bind[i]);
      const forward=new Vector3(0,0,1).applyQuaternion(rotation);
      assert.ok(Math.abs(p.y-rest[i]-topAt(pavement,p.x,p.z))<.001);
      assert.ok(Math.abs(Math.asin(forward.y)-Math.atan(.1*Math.sin(yaw)))<.001);
    }
  }
  assert.equal(probes,12);
  const level=()=>feet[0].getWorldPosition(new Vector3()).y-rest[0];
  // The sampled surface never owns a hit, ride, long frame or non-Career pose.
  for(const anim of ['hit','ride','run','crouch']){
    pose.update({...npc,anim},1,.016,0,undefined,undefined,height);
    assert.equal(probes,12);
  }
  pose.update(npc,2,.3,0,undefined,undefined,height);
  assert.equal(probes,12);
  assert.ok(Math.abs(level())<.001);
  pose.update(npc,3,.016,0,undefined,undefined,height);
  assert.ok(level()>.15);
  pose.update(npc,4,.016,0);
  assert.ok(Math.abs(level())<.001);
  pavement.dispose();
  pose.dispose();
});

for(const hz of [30,60,120])test(`streamed steps, pause and relocation at ${hz} Hz`,async()=>{
  const {root,scene,pose,npc}=await citizen(127);
  const dt=1/hz,foot=scene.getObjectByName('LeftFoot'),ankle=()=>foot.getWorldPosition(new Vector3());
  const rest=ankle().y;
  let t=0;
  function update(height,seconds=dt,snap=false){
    pose.pedestrianTravel(0,snap);
    pose.update(npc,t+=seconds,seconds,0,undefined,undefined,()=>height);
    return ankle();
  }
  let previous=update(0,dt,true);
  for(const height of [.23,0,.115]){
    let slip=0,peak=0;
    for(let i=0;i<hz;i++){
      const p=update(height);
      slip+=Math.hypot(p.x-previous.x,p.z-previous.z);
      peak=Math.max(peak,Math.abs(p.y-previous.y));
      previous=p;
    }
    assert.ok(peak<=2*dt+.0001,`step jump ${peak}`);
    assert.ok(slip<.001,`support drift ${slip}`);
    assert.ok(Math.abs(previous.y-rest-height)<.001);
  }
  assert.ok(update(.23,0).distanceTo(previous)<1e-6);
  root.position.x+=20;
  assert.ok(Math.abs(update(0,dt,true).y-rest)<.001);
  pose.dispose();
});
