import {readFile} from 'node:fs/promises';
import {expect,test} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {FirstPersonBody} from './FirstPersonBody';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {createBody,MOTOR,ROYALE_FOOT_MOTION} from './playerCore.mjs';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';

test('the rendered unarmed body mixes a measured Walk and Run, and stops against a collision',()=>{
  const group=new T.Group();
  const mixer=new T.AnimationMixer(group);
  const animation=(name:string,duration:number)=>mixer.clipAction(new T.AnimationClip(name,duration,[]));
  const idle=animation('Idle',3),walk=animation('Walk',1.2),run=animation('Run',.7);
  const actor={group,mixer,idle,walk,run,clips:{Idle:idle,Walk:walk,Run:run}} as Actor;
  const player={x:0,z:0,speed:0,health:100,weapon:'',nextShot:0} as Player;
  const body=createBody(), rig=new FirstPersonBody(new T.Scene());
  let time=0;
  function sample(speed:number,travel:number,frames:number){
    player.speed=speed;body.travelX=travel;body.travelZ=0;
    for(let frame=0;frame<frames;frame++){
      time+=1/60;rig.update(actor,player,body,time,1/60,undefined,false);
    }
  }
  const weight=(action:T.AnimationAction|undefined)=>action?.isRunning()?action.getEffectiveWeight():0;
  sample(0,0,14);
  expect(weight(actor.idle)).toBeCloseTo(1);
  sample(MOTOR.walk,MOTOR.walk,40);
  expect(weight(actor.walk)).toBeCloseTo(1);
  expect(actor.walk!.getEffectiveTimeScale()).toBeCloseTo(1);
  expect(weight(actor.run)).toBeCloseTo(0);
  sample(MOTOR.run,MOTOR.run,40);
  expect(weight(actor.run)).toBeCloseTo(1);
  expect(actor.run!.getEffectiveTimeScale()).toBeCloseTo(1);
  expect(weight(actor.walk)).toBeCloseTo(0);
  sample(MOTOR.run,0,16); // measured displacement blocked while the previous report is stale
  expect(weight(actor.idle)).toBeCloseTo(1);
  expect(weight(actor.run)).toBeCloseTo(0);
});

async function loadHija(){
  const data=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb',import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
}

test('Career and Royale Turi keep the live stride during an interrupted walk, run, pause and reversal',async()=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene);
  const bones=humanoidBones(group);
  const feet=['leftfoot','rightfoot'].map(name=>bones.get(name)!);
  for(const royale of [false,true]){
    const mixer=new T.AnimationMixer(group);
    const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
    const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
    const player={x:0,z:0,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    const body=createBody(),rig=new FirstPersonBody(new T.Scene());
    let time=0;
    const frame=(speed:number,dt=1/60)=>{
      player.speed=speed;body.travelZ=-speed;time+=dt;
      rig.update(actor,player,body,time,dt,undefined,false,undefined,undefined,royale);
    };
    const weights=()=>[actor.idle!,actor.walk!,actor.run!].map(a=>a.isRunning()?a.getEffectiveWeight():0);
    try{
      for(let i=0;i<15;i++)frame(0);
      for(let i=0;i<7;i++)frame(MOTOR.walk);
      const [idle,walk]=weights();
      expect(idle).toBeGreaterThan(0);
      expect(walk).toBeGreaterThan(idle);
      const phase=actor.walk!.time/actor.walk!.getClip().duration;
      frame(MOTOR.run);
      const [idleAfter,walkAfter,runAfter]=weights();
      expect(runAfter).toBeGreaterThan(0);
      expect(idleAfter).toBeLessThan(idle);
      expect(walkAfter).toBeLessThan(walk);
      expect(idleAfter+walkAfter+runAfter).toBeCloseTo(1,6);
      const run=actor.run!,walkAction=actor.walk!;
      expect(run.time-run.getEffectiveTimeScale()/60).toBeCloseTo(phase*run.getClip().duration,6);
      const snapshot=()=>[...weights(),mixer.time,actor.idle!.time,walkAction.time,run.time];
      const paused=snapshot();
      const planted=feet.map(foot=>foot.getWorldPosition(new T.Vector3()));
      const spine=bones.get('spine1')!, chest=spine.quaternion.clone();
      for(let i=0;i<8;i++)frame(MOTOR.run,0);
      expect(snapshot()).toEqual(paused);
      expect(spine.quaternion.angleTo(chest)).toBeLessThan(1e-5);
      feet.forEach((foot,i)=>expect(foot.getWorldPosition(new T.Vector3()).distanceTo(planted[i])).toBeLessThan(1e-5));
      const previousTime=walkAction.time;
      frame(1);
      expect(weights()[1]).toBeGreaterThan(walkAfter);
      expect(walkAction.time).toBeCloseTo(previousTime+walkAction.getEffectiveTimeScale()/60,6);
      for(let i=0;i<24;i++){
        const previous=weights();
        frame([0,MOTOR.walk,MOTOR.run,MOTOR.run,MOTOR.run,1][i%6]);
        const current=weights();
        expect(current.reduce((a,b)=>a+b)).toBeCloseTo(1,6);
        current.forEach((w,k)=>expect(Math.abs(w-previous[k])).toBeLessThan(.094));
      }
      for(let i=0;i<13;i++)frame(0);
      expect(weights()).toEqual([1,0,0]);
    }finally{rig.dispose();mixer.stopAllAction();}
  }
},20000);

async function groundStride(royale:boolean,hz:number){
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene),bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:3,z:-9,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(royale?-.9:2.3),rig=new FirstPersonBody(new T.Scene());
  const motor=royale?ROYALE_FOOT_MOTION:MOTOR;
  const dt=1/hz;
  body.y=2;
  const point=(name:string)=>bones.get(name)!.getWorldPosition(new T.Vector3());
  let time=0,velocity=0;
  const frame=(target:number,delta=dt,firstPerson=false)=>{
    const change=(target?motor.accel:motor.brake)*delta;
    velocity+=T.MathUtils.clamp(target-velocity,-change,change);
    body.travelX=-Math.sin(body.yaw)*velocity;
    body.travelZ=-Math.cos(body.yaw)*velocity;
    player.speed=Math.abs(velocity);
    player.x+=body.travelX*delta;
    player.z+=body.travelZ*delta;
    time+=delta;
    rig.update(actor,player,body,time,delta,undefined,firstPerson,undefined,undefined,royale);
    expect(group.position.toArray()).toEqual([player.x,body.y,player.z]);
  };
  const dispose=()=>{rig.dispose();mixer.stopAllAction();};
  return {motor,group,body,player,point,frame,dt,dispose,setVelocity:(next:number)=>{velocity=next;}};
}

test.each([[false,60,7],[true,30,3]] as const)(
  'Hija drives the first stride off a stationary rear toe (Royale %s, %s Hz)',async(royale,hz,frames)=>{
  const {motor,body,player,point,frame,dispose}=await groundStride(royale,hz);
  try{
    for(let i=0;i<25;i++)frame(0);
    const rear=point('righttoebase'),heel=point('rightfoot');
    const forward=new T.Vector3(-Math.sin(body.yaw),0,-Math.cos(body.yaw));
    const reach=(bone:string)=>point(bone).sub(new T.Vector3(player.x,body.y,player.z)).dot(forward);
    const standing=point('hips').y;
    for(let i=0;i<frames;i++){
      frame(motor.run);
      expect(point('righttoebase').distanceTo(rear)).toBeLessThan(.004);
    }
    expect(point('rightfoot').y-heel.y).toBeGreaterThan(.07);
    expect(standing-point('hips').y).toBeGreaterThan(.065);
    expect(reach('leftleg')).toBeGreaterThan(.35);
    expect(reach('head')).toBeGreaterThan(.13);
    expect(point('lefttoebase').y-body.y).toBeGreaterThan(.17);
    const joints=['leftleg','rightfoot','righttoebase','hips','head'];
    const paused=joints.map(point);
    for(let i=0;i<5;i++)frame(motor.run,0);
    joints.forEach((key,i)=>expect(point(key).distanceTo(paused[i])).toBeLessThan(1e-5));
    for(let i=0;i<hz*.27;i++)frame(motor.run);
    expect(point('righttoebase').distanceTo(rear)).toBeGreaterThan(.9);
    expect(point('hips').y-body.y).toBeGreaterThan(.90);

    // The camera can cut in the middle of the next push-off. Even a
    // zero-time cut must return the unshifted pelvis to the eye view.
    for(let i=0;i<hz;i++)frame(0);
    for(let i=0;i<frames;i++)frame(motor.sprint);
    expect(point('hips').y-body.y).toBeLessThan(.87);
    frame(motor.sprint,0,true);
    expect(point('hips').y-body.y).toBeGreaterThan(.9);
  }finally{dispose();}
},20000);

test.each([[false,60,74,'left'],[true,30,30,'right']] as const)(
  'Hija loads a planted boot, steps into idle and pushes off on reversal (Royale %s, %s Hz)',async(royale,hz,runFrames,lead)=>{
  const {motor,group,body,player,point,frame,dt,dispose,setVelocity}=await groundStride(royale,hz);
  try{
    for(let i=0;i<25;i++)frame(0);
    for(let i=0;i<runFrames;i++)frame(motor.run);
    while(player.speed>0)frame(0);
    const support=lead+'toebase',swing=lead==='right'?'lefttoebase':'righttoebase';
    const planted=point(support),loaded=point('hips');
    expect(planted.y-body.y).toBeGreaterThan(.03);
    expect(planted.y-body.y).toBeLessThan(.055);
    expect(point(swing).y-body.y).toBeGreaterThan(.12);
    expect(loaded.y-body.y).toBeLessThan(.85);
    for(let i=0;i<6;i++)frame(0,0);
    expect(point('hips').distanceTo(loaded)).toBeLessThan(1e-5);
    expect(point(support).distanceTo(planted)).toBeLessThan(1e-5);
    let lift=0;
    for(let i=1;i<=hz*.45;i++){
      frame(0);
      const boot=point(support);
      if(i<=hz*.11)expect(boot.distanceTo(planted)).toBeLessThan(.002);
      if(i>=hz*.18)expect(point(swing).y-body.y).toBeLessThan(.06);
      expect(boot.y-body.y).toBeGreaterThan(.025);
      lift=Math.max(lift,boot.y-planted.y);
    }
    expect(lift).toBeGreaterThan(.075);
    expect(point('hips').y-loaded.y).toBeGreaterThan(.085);
    expect(point(support).y-body.y).toBeLessThan(.06);

    for(let i=0;i<hz;i++)frame(motor.run);
    const initial=group.quaternion.clone();
    for(let i=0;i<Math.ceil(motor.run/(motor.accel*dt));i++)frame(-motor.run);
    expect(group.quaternion.angleTo(initial)).toBeLessThan(16*dt);
    for(let i=0;i<hz*.45;i++)frame(-motor.run);
    expect(group.quaternion.angleTo(initial)).toBeCloseTo(Math.PI,2);
    expect(point('hips').y-body.y).toBeGreaterThan(.90);

    // Sprint into a blocked move, then warp while the foot is planted.
    // A reused player object must not leave its boot pointing at the old site.
    body.yaw+=Math.PI;
    setVelocity(motor.run);
    for(let i=0;i<hz*.4;i++)frame(motor.sprint);
    setVelocity(0);
    for(let i=0;i<hz*.15;i++)frame(0);
    expect(point('hips').y-body.y).toBeLessThan(.85);
    player.x+=10;
    frame(0,0);
    expect(point('hips').y-body.y).toBeGreaterThan(.895);
    for(const foot of [support,swing])expect(Math.abs(point(foot).x-player.x)).toBeLessThan(.6);
  }finally{dispose();}
},20000);

test.each([[false,0],[false,MOTOR.run],[true,0],[true,MOTOR.run]] as const)(
  'Turi absorbs a running jump on his support foot and releases on time (Royale %s, exit speed %s)',async (royale,exitSpeed)=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene);
  const bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:5,z:-3,speed:MOTOR.run,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(),rig=new FirstPersonBody(new T.Scene());
  body.travelZ=-MOTOR.run;
  body.y=2;
  let time=0;
  const frame=(dt=1/60)=>{
    time+=dt;
    rig.update(actor,player,body,time,dt,undefined,false,undefined,undefined,royale);
  };
  const height=(name:string)=>bones.get(name)!.getWorldPosition(new T.Vector3()).y-body.y;
  try {
    frame();
    await import('./turiJumpPresentation.mjs');
    for(let i=0;i<20;i++)frame();
    body.grounded=false;
    for(let i=1;i<36;i++){
      body.vy=MOTOR.jumpSpeed-MOTOR.gravity*i/60;
      frame();
    }
    body.grounded=true;
    body.landUntil=time+.16;
    body.vy=0;
    body.travelZ=-exitSpeed;
    player.speed=exitSpeed;
    frame();
    const contact=height('hips');
    const support=height('leftfoot')<height('rightfoot')?'leftfoot':'rightfoot';
    const ankle=height(support);
    for(let i=0;i<4;i++)frame();
    const bent=height('hips');
    expect(contact-bent).toBeGreaterThan(.05);
    expect(contact-bent).toBeLessThan(.13);
    expect(Math.abs(height(support)-ankle)).toBeLessThan(.008);
    for(let i=0;i<6;i++)frame(0);
    expect(height('hips')).toBeCloseTo(bent,5);
    for(let i=0;i<8;i++)frame();
    expect(group.position.toArray()).toEqual([5,2,-3]);
    expect(body.y).toBe(2);
    expect(player.speed).toBe(exitSpeed);
  }finally{rig.dispose();mixer.stopAllAction();}
},20000);

test.each([false,true])('Hija plants the leading boot and clears the pavement on a reversible crouch (Royale %s)',async royale=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene);
  const bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:3,z:-9,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(royale?-1.3:.4),rig=new FirstPersonBody(new T.Scene());
  body.y=2;
  const point=(side:string)=>bones.get(side+'toebase')!.getWorldPosition(new T.Vector3());
  const slide=(a:T.Vector3,b:T.Vector3)=>Math.hypot(a.x-b.x,a.z-b.z);
  const hz=royale?30:60;
  let time=0;
  const frame=(dt=1/hz)=>{
    time+=dt;
    rig.update(actor,player,body,time,dt,undefined,false,undefined,undefined,royale);
  };
  try{
    for(let i=0;i<hz/2;i++)frame();
    const planted=point('left');
    let previous=point('right'),groundSlip=0,highest=0;
    const move=(crouch:boolean,frames:number)=>{
      body.crouched=crouch;
      body.eye=crouch?MOTOR.crouchEye:MOTOR.eye;
      for(let i=0;i<frames;i++){
        frame();
        const lead=point('left'),rear=point('right');
        expect(slide(lead,planted)).toBeLessThan(.035);
        expect(lead.y-body.y).toBeGreaterThan(.025);
        expect(lead.y-body.y).toBeLessThan(.065);
        if(Math.max(previous.y,rear.y)-body.y<.06)groundSlip+=slide(previous,rear);
        highest=Math.max(highest,rear.y-body.y);
        previous=rear;
      }
    };
    const knee=bones.get('rightleg')!;
    const upright=knee.getWorldPosition(new T.Vector3());
    move(true,1);
    expect(upright.distanceTo(knee.getWorldPosition(new T.Vector3()))).toBeLessThan(3/hz);
    move(true,hz/10-1);
    const paused=point('right');
    for(let i=0;i<4;i++)frame(0);
    expect(paused.distanceTo(point('right'))).toBeLessThan(1e-5);
    move(false,hz/30);
    move(true,Math.ceil(.22*hz));
    expect(point('right').y-body.y).toBeLessThan(.06);
    move(false,Math.ceil(.26*hz));
    expect(groundSlip).toBeLessThan(.035);
    expect(highest).toBeGreaterThan(.11);
    expect(highest).toBeLessThan(.145);
    expect(group.position.toArray()).toEqual([3,2,-9]);
  }finally{rig.dispose();mixer.stopAllAction();}
},20000);

test('Hija bends both knees, sits and reclines, then reverses without drifting during pause',async()=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene);
  const bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:3,z:-9,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(),rig=new FirstPersonBody(new T.Scene());
  body.y=2;
  const point=(name:string)=>bones.get(name)!.getWorldPosition(new T.Vector3());
  const height=(name:string)=>point(name).y-body.y;
  let time=0;
  const frame=(dt=1/60)=>{time+=dt;rig.update(actor,player,body,time,dt,undefined,false)};
  const hold=(frames:number)=>{for(let n=0;n<frames;n++)frame()};
  const pause=()=>{
    const keys=['hips','head','leftfoot','righttoebase','leftleg','rightleg'];
    const positions=keys.map(point);
    for(let n=0;n<6;n++)frame(0);
    keys.forEach((key,i)=>expect(point(key).distanceTo(positions[i])).toBeLessThan(1e-5));
  };
  try{
    hold(32);
    const top=height('hips');
    body.crouched=true;
    body.eye=MOTOR.crouchEye;
    frame();
    expect(Math.abs(top-height('hips'))).toBeLessThan(.02);
    hold(6);pause();hold(15);
    for(const side of ['left','right']){
      expect(height(side+'leg')).toBeGreaterThan(height(side+'foot')+.15);
      expect(height(side+'toebase')).toBeGreaterThan(.02);
      expect(height(side+'toebase')).toBeLessThan(.07);
    }
    expect(top-height('hips')).toBeGreaterThan(.45);
    body.resting=true;
    hold(32);pause();
    expect(height('head')).toBeGreaterThan(.65);
    hold(48);pause();
    expect(height('hips')).toBeGreaterThan(.10);
    expect(height('head')).toBeGreaterThan(.10);
    expect(height('head')).toBeLessThan(.23);
    expect(body.y).toBe(2);
    expect(player).toMatchObject({x:3,z:-9,health:100});
    body.resting=false;
    hold(60);
    expect(height('head')).toBeGreaterThan(.72);
    body.crouched=false;
    body.eye=MOTOR.eye;
    hold(20);
    expect(height('hips')).toBeGreaterThan(.85);
  }finally{
    rig.dispose();
    mixer.stopAllAction();
    mixer.uncacheRoot(group);
  }
});

test.each([[false,60,1],[true,30,-1]] as const)(
  'Standing Turi turns on alternating feet, keeping the support boot down (Royale %s, %s Hz)',async (royale,hz,sign)=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene),bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:3,z:-9,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(),rig=new FirstPersonBody(new T.Scene());
  body.y=2;
  body.yaw=Math.PI;
  let time=0;
  const frame=(dt=1/hz,firstPerson=false)=>{
    time+=dt;
    rig.update(actor,player,{...body},time,dt,undefined,firstPerson,undefined,undefined,royale);
  };
  const foot=(side:string)=>bones.get(side+'toebase')!.getWorldPosition(new T.Vector3());
  const lead=sign>0?'left':'right',trail=sign>0?'right':'left';
  const heading=()=>sign*(group.rotation.y-2*Math.PI);
  try {
    for(let i=0;i<hz/2;i++)frame();
    const start=[foot(lead),foot(trail)];
    let landed:T.Vector3|undefined,lastYaw=0;
    body.yaw+=sign*Math.PI/2;
    for(let i=1;i<=hz/2;i++){
      frame();
      const a=foot(lead),b=foot(trail);
      expect(heading()).toBeGreaterThanOrEqual(lastYaw);
      lastYaw=heading();
      if(i<=.20*hz)expect(b.distanceTo(start[1])).toBeLessThan(.015);
      if(i===Math.round(.22*hz))landed=a;
      if(landed && i<=.35*hz)expect(a.distanceTo(landed)).toBeLessThan(.002);
      if(i===Math.round(.32*hz))expect(b.y-start[1].y).toBeGreaterThan(.08);
      if(i===Math.round(.1*hz)){
        expect(a.y-start[0].y).toBeGreaterThan(.08);
        const yaw=heading();
        frame(0);
        expect(heading()).toBe(yaw);
        expect(foot(lead).distanceTo(a)).toBeLessThan(1e-5);
        expect(foot(trail).distanceTo(b)).toBeLessThan(1e-5);
      }
    }
    expect(heading()).toBeCloseTo(Math.PI/2,5);
    expect(group.position.toArray()).toEqual([player.x,body.y,player.z]);
    body.yaw-=sign*Math.PI/2;
    for(let i=0;i<hz*.1;i++)frame();
    const interrupted=heading();
    // A quick reversal can cross the whole return window between frames.
    body.yaw+=sign*5*Math.PI/6;
    frame();
    expect(heading()).toBeGreaterThan(interrupted);
    for(let i=0;i<hz*.6;i++)frame();
    expect(heading()).toBeCloseTo(5*Math.PI/6,5);

    // A tiny change across the opposite heading should keep the first step.
    body.yaw+=sign*(Math.PI-.01);
    for(let i=0;i<hz*.1;i++)frame();
    const beforeWrap=heading();
    body.yaw-=sign*(2*Math.PI-.02);
    frame();
    expect(heading()).toBeGreaterThan(beforeWrap);
    frame(1/hz,true);
    expect(group.rotation.y).toBeCloseTo(body.yaw+Math.PI,6);

    // Retry keeps the loaded actor but creates a new player and body.
    body.yaw+=sign*Math.PI/2;
    for(let i=0;i<hz*.1;i++)frame();
    const restored=createBody(.4);
    rig.update(actor,{...player},restored,0,0,undefined,false,undefined,undefined,royale);
    expect(group.rotation.y).toBeCloseTo(restored.yaw+Math.PI,6);
  }finally{rig.dispose();mixer.stopAllAction();}
});
