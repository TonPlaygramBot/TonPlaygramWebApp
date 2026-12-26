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
  return {pose,frame,point,headYaw,npc};
}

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
