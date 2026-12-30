import {readFile} from 'node:fs/promises';
import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {FirstPersonBody} from './FirstPersonBody';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {createBody,MOTOR} from './playerCore.mjs';
import {DEFAULT_LOADOUT} from '../startingLoadout.mjs';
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

test('Career keeps the same stride and toe positions across a walk, run, sprint turn and stop at 30–120 Hz',async()=>{
  const gltf=await loadHija();
  const samples=[30,60,90,120].map(hz=>{
    const group=normalizePlayableHuman(clone(gltf.scene)),bones=humanoidBones(group);
    const mixer=new T.AnimationMixer(group),rig=new FirstPersonBody(new T.Scene());
    const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
    const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
    const player={x:0,z:0,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    const body=createBody(),dt=1/hz;
    let time=0;
    const step=(x:number,z:number,frames:number)=>{
      body.travelX=x;body.travelZ=z;player.speed=Math.hypot(x,z);
      for(let i=0;i<frames;i++){
        player.x+=x*dt;player.z+=z*dt;time+=dt;
        rig.update(actor,player,body,time,dt,undefined,false);
      }
    };
    const sample=(clip:T.AnimationAction)=>{
      expect(clip.getEffectiveWeight()).toBeCloseTo(1,6);
      return {
        phase:clip.time/clip.getClip().duration,
        toes:['lefttoebase','righttoebase'].map(key=>bones.get(key)!.getWorldPosition(new T.Vector3()))
      };
    };
    try{
      step(0,0,hz/5);
      step(0,-MOTOR.walk,hz);
      const walk=sample(clips.Walk);
      step(0,-MOTOR.run,hz);
      const run=sample(clips.Run);
      step(MOTOR.sprint,0,hz);
      const sprint=sample(clips.Run);
      step(0,0,hz/5);
      expect(clips.Idle.getEffectiveWeight()).toBeCloseTo(1,6);
      expect(clips.Run.isRunning()).toBe(false);
      return [walk,run,sprint];
    }finally{rig.dispose();mixer.stopAllAction();mixer.uncacheRoot(group);}
  });
  for(const poses of samples)poses.forEach(({phase,toes},i)=>{
    const reference=samples[0][i];
    expect(Math.abs(phase-reference.phase)).toBeLessThan(.001);
    toes.forEach((toe,j)=>expect(toe.distanceTo(reference.toes[j])).toBeLessThan(.01));
  });
},30000);

// Check the entire deformed boot surface independently of the small runtime
// support sample. A stable ankle can still leave the toes buried.
function measureBoots(group:T.Object3D,floor:number,soles:number[]){
  const vertex=new T.Vector3();
  soles.fill(Infinity);
  group.updateMatrixWorld(true);
  group.traverse(mesh=>{
    if(!(mesh instanceof T.SkinnedMesh))return;
    mesh.skeleton.update();
    const positions=mesh.geometry.getAttribute('position');
    for(let i=0;i<positions.count;i++){
      if(positions.getY(i)>.2)continue;
      mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld);
      const side=positions.getX(i)>0?0:1;
      soles[side]=Math.min(soles[side],vertex.y-floor);
    }
  });
  return Math.min(...soles);
}

test.each([false,true])('Hija rolls over both boots without digging into the street on Walk (Royale %s)',async royale=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene);
  const mixer=new T.AnimationMixer(group),rig=new FirstPersonBody(new T.Scene());
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:5,z:-3,speed:MOTOR.walk,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(),bones=humanoidBones(group);
  body.travelZ=-MOTOR.walk;
  body.y=2;
  let time=0;
  const frame=(dt=1/60)=>{
    time+=dt;
    player.z+=body.travelZ*dt;
    rig.update(actor,player,body,time,dt,undefined,false,undefined,undefined,royale);
  };
  try{
    frame();
    await import('./turiJumpPresentation.mjs');
    for(let i=0;i<24;i++)frame();
    const soles=[0,0],lift=[0,0],plant=[Infinity,Infinity];
    for(let i=0;i<40;i++){
      frame();
      expect(group.position.toArray()).toEqual([player.x,body.y,player.z]);
      const contact=measureBoots(group,body.y,soles);
      expect(contact).toBeGreaterThanOrEqual(0);
      expect(contact).toBeLessThan(.014);
      for(let j=0;j<2;j++){
        lift[j]=Math.max(lift[j],soles[j]);
        plant[j]=Math.min(plant[j],soles[j]);
      }
      if(i===19){
        const toes=['lefttoebase','righttoebase'].map(key=>bones.get(key)!);
        const paused=toes.map(toe=>toe.getWorldPosition(new T.Vector3()));
        for(let j=0;j<6;j++)frame(0);
        toes.forEach((toe,j)=>expect(toe.getWorldPosition(new T.Vector3()).distanceTo(paused[j])).toBeLessThan(1e-5));
      }
    }
    expect(Math.min(...lift)).toBeGreaterThan(.02);
    expect(Math.max(...plant)).toBeLessThan(.002);
    expect(body.travelZ).toBe(-MOTOR.walk);
    player.speed=body.travelZ=0;
    for(let i=0;i<13;i++){
      frame();
      expect(measureBoots(group,body.y,soles)).toBeGreaterThanOrEqual(0);
    }
    expect(body.y).toBe(2);
  }finally{rig.dispose();mixer.stopAllAction();}
},20000);

test.each([false,true])('Hija keeps both boots above the street during carry, aimed strafe and retreat (Royale %s)',async royale=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene),bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group),rig=new FirstPersonBody(new T.Scene());
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:3,z:-6,speed:0,health:100,lastDamage:-100,weapon:DEFAULT_LOADOUT[0],nextShot:0} as Player;
  // Only the character skin is measured. Keep the item in cache to avoid a network request.
  (rig as unknown as {models:Map<string,T.Group>}).models.set(player.weapon,new T.Group());
  const body=createBody(),soles=[0,0];
  body.y=2;
  let time=0;
  const step=(dt=1/60)=>{
    time+=dt;
    player.x+=body.travelX*dt;
    player.z+=body.travelZ*dt;
    rig.update(actor,player,body,time,dt,undefined,false,undefined,undefined,royale);
  };
  const point=(key:string)=>bones.get(key)!.getWorldPosition(new T.Vector3());
  try{
    step();
    await vi.waitFor(()=>expect(rig).toHaveProperty('turiJump.bootMesh'),{timeout:5000});
    for(const [dx,dz,aim] of [[0,0,false],[0,-MOTOR.walk,false],[MOTOR.walk,0,true],[0,MOTOR.run,true]] as const){
      player.speed=Math.hypot(dx,dz);
      body.travelX=dx;body.travelZ=dz;body.aim=aim;
      let closest=Infinity;
      for(let i=0;i<38;i++){
        step();
        expect(group.position.toArray()).toEqual([player.x,body.y,player.z]);
        if(i%2===0){
          const height=measureBoots(group,body.y,soles);
          expect(height,`Travel (${dx},${dz}) frame ${i}`).toBeGreaterThanOrEqual(0);
          closest=Math.min(closest,height);
        }
      }
      expect(closest).toBeLessThan(.004);
      const joints=['lefttoebase','righttoebase','lefthand','righthand','head'];
      const before=joints.map(point),weapon=rig.weapon.position.clone();
      for(let i=0;i<4;i++)step(0);
      joints.forEach((key,i)=>expect(point(key).distanceTo(before[i])).toBeLessThan(1e-5));
      expect(rig.weapon.position.distanceTo(weapon)).toBeLessThan(1e-5);
    }
  }finally{rig.dispose();mixer.stopAllAction();mixer.uncacheRoot(group);}
},30000);

test('Hija looks up and down across the turned face without moving hands, feet or body on the same clip',async()=>{
  const gltf=await loadHija();
  function make(){
    const group=normalizePlayableHuman(clone(gltf.scene));
    const mixer=new T.AnimationMixer(group),rig=new FirstPersonBody(new T.Scene());
    const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
    const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
    const player={x:3,z:-7,speed:MOTOR.walk,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    const body=createBody(.82),bones=humanoidBones(group);
    const point=(id:string)=>bones.get(id)!.getWorldPosition(new T.Vector3());
    let time=0;
    return {
      frame(pitch:number,dt=1/60){
        body.pitch=pitch;body.travelZ=-player.speed;time+=dt;
        rig.update(actor,player,body,time,dt,undefined,false);
        const front=point('headfront').sub(point('head')).normalize();
        return {pitch:Math.asin(front.y),yaw:Math.atan2(front.x,front.z),
          points:['hips','spine2','lefthand','righthand','leftfoot','rightfoot'].map(point)};
      },
      dispose(){rig.dispose();mixer.stopAllAction();mixer.uncacheRoot(group);}
    };
  }
  const flat=make(),tilted=make();
  try{
    for(const pitch of [1.3,-1.48,0]){
      for(let i=0;i<42;i++){
        const rest=flat.frame(0),look=tilted.frame(pitch);
        expect(look.yaw).toBeCloseTo(rest.yaw,5);
        look.points.forEach((p,j)=>expect(p.distanceTo(rest.points[j])).toBeLessThan(1e-5));
        if(i===41){
          const delta=look.pitch-rest.pitch;
          expect(Math.abs(delta)).toBeLessThan(.321);
          if(pitch)expect(delta*Math.sign(pitch)).toBeGreaterThan(.29);
          else expect(Math.abs(delta)).toBeLessThan(.001);
          for(let j=0;j<5;j++){
            flat.frame(0,0);
            const paused=tilted.frame(-pitch,0);
            expect(paused.pitch).toBeCloseTo(look.pitch,5);
            expect(paused.yaw).toBeCloseTo(look.yaw,5);
          }
        }
      }
    }
  }finally{flat.dispose();tilted.dispose();}
},20000);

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
    const soles=[Infinity,Infinity];
    const clearance=()=>measureBoots(group,body.y,soles);
    const sole=clearance();
    expect(sole).toBeGreaterThanOrEqual(0);
    expect(sole).toBeLessThan(.006);
    for(let i=0;i<6;i++)frame(0);
    expect(height('hips')).toBeCloseTo(bent,5);
    for(let i=0;i<8;i++){
      frame();
      expect(clearance()).toBeGreaterThanOrEqual(0);
    }
    expect(group.position.toArray()).toEqual([5,2,-3]);
    expect(body.y).toBe(2);
    expect(player.speed).toBe(exitSpeed);
    // Check the next support change too, after the jump layer has faded.
    if(exitSpeed)for(let i=0;i<24;i++){
      frame();
      expect(clearance()).toBeGreaterThanOrEqual(0);
    }
    if(!exitSpeed){
      // Compare to the same private Idle clip at the identical time, with
      // no IK, to catch a translated pelvis or a knee pulled out of its pose.
      const reference=clone(group),raw=humanoidBones(reference);
      const original=new T.AnimationMixer(reference);
      original.clipAction(actor.idle!.getClip()).play();
      const point=(name:string,rig=bones)=>rig.get(name)!.getWorldPosition(new T.Vector3());
      for(let i=13;i<=88;i++){
        frame();
        if(i%10===0||i===61){
          expect(clearance()).toBeGreaterThanOrEqual(0);
          expect(Math.max(...soles)).toBeLessThan(.003);
        }
        if(i<32)continue; // Let the airborne pose finish fading away.
        original.setTime(actor.idle!.time);
        expect(group.position.toArray()).toEqual([5,2,-3]);
        expect(point('hips').distanceTo(point('hips',raw))).toBeLessThan(1e-5);
        for(const side of ['left','right']){
          const shift=point(side+'foot').sub(point(side+'foot',raw));
          expect(Math.hypot(shift.x,shift.z)).toBeLessThan(1e-5);
          expect(point(side+'leg').distanceTo(point(side+'leg',raw))).toBeLessThan(.014);
        }
        if(i===61){
          const keys=['hips','leftleg','rightleg','leftfoot','rightfoot','lefttoebase','righttoebase'];
          const frozen=keys.map(key=>point(key));
          for(let j=0;j<8;j++)frame(0);
          keys.forEach((key,j)=>expect(point(key).distanceTo(frozen[j])).toBeLessThan(1e-5));
        }
      }
      original.stopAllAction();
      original.uncacheRoot(reference);
    }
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

test.each([[MOTOR.walk,'Walk'],[MOTOR.run,'Run']] as const)(
  'Hija %s %s ordinary measured stop changes only the outgoing Walk cadence',async (velocity,name)=>{
    const gltf=await loadHija();
    const group=normalizePlayableHuman(gltf.scene);
    const mixer=new T.AnimationMixer(group);
    const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
    const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
    const player={x:0,z:0,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
    const body=createBody(),rig=new FirstPersonBody(new T.Scene());
    const hz=60,dt=1/hz;
    let time=0;
    const frame=(reported:number,travel:number)=>{
      player.speed=reported;body.travelZ=-travel;
      player.z-=travel*dt;time+=dt;
      rig.update(actor,player,body,time,dt,undefined,false);
    };
    const weight=(a:T.AnimationAction)=>a.enabled&&a.isScheduled()?a.getEffectiveWeight():0;
    try{
      for(let i=0;i<18;i++)frame(0,0);
      for(let i=0;i<60;i++)frame(velocity,velocity);
      const outgoing=(name==='Walk'?actor.walk:actor.run)!;
      expect(weight(outgoing)).toBeCloseTo(1,6);
      const duration=outgoing.getClip().duration;
      expect(duration).toBeCloseTo(name==='Walk'?31/30:19/30,5);
      const movingRate=outgoing.getEffectiveTimeScale();
      expect(movingRate).toBeGreaterThan(.9);
      const stoppedPosition=group.position.clone(),stoppedZ=player.z;
      let live=0,phaseAdvance=0;
      for(let i=0;i<13;i++){
        const prior=outgoing.time;
        // Report is stale, but measured travel is zero (normal blocked stop).
        frame(velocity,0);
        const w=weight(outgoing),sum=[actor.idle!,actor.walk!,actor.run!].reduce((a,b)=>a+weight(b),0);
        expect(sum).toBeCloseTo(1,6);
        if(w>1e-6){
          live++;
          const rate=name==='Walk'?.12:1;
          expect(outgoing.getEffectiveTimeScale()).toBeCloseTo(rate,6);
          const advance=(outgoing.time-prior+duration)%duration;
          expect(advance).toBeCloseTo(rate*dt,5);
          phaseAdvance+=advance;
        }
        expect(player.z).toBe(stoppedZ);
        expect(group.position.distanceTo(stoppedPosition)).toBeLessThan(1e-8);
      }
      expect(live).toBeGreaterThan(0);
      expect(phaseAdvance).toBeLessThanOrEqual((name==='Walk'?.12:1)*.18+1e-6);
      expect(weight(actor.idle!)).toBeCloseTo(1,6);
      expect(weight(outgoing)).toBeCloseTo(0,6);
      for(let i=0;i<30;i++)frame(velocity,velocity);
      expect(weight(outgoing)).toBeCloseTo(1,6);
      expect(outgoing.getEffectiveTimeScale()).toBeCloseTo(movingRate,2);
    }finally{rig.dispose();mixer.stopAllAction();mixer.uncacheRoot(group);}
  },20000);

test('Hija ordinary Walk stop resets only after a complete idle between interrupted Run episodes',async ()=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(gltf.scene);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:0,z:0,speed:0,health:100,weapon:'',nextShot:0} as Player;
  const body=createBody(),rig=new FirstPersonBody(new T.Scene());
  const dt=1/60;let time=0;
  const frame=(travel:number)=>{
    player.speed=travel;body.travelZ=-travel;player.z-=travel*dt;time+=dt;
    rig.update(actor,player,body,time,dt,undefined,false);
  };
  const weight=(a:T.AnimationAction)=>a.enabled&&a.isScheduled()?a.getEffectiveWeight():0;
  const move=(speed:number,n:number)=>{for(let i=0;i<n;i++)frame(speed)};
  const stop=(rate:number,n:number)=>{let live=0;for(let i=0;i<n;i++){
    frame(0);
    if(weight(actor.walk!)>1e-6){live++;expect(actor.walk!.getEffectiveTimeScale()).toBeCloseTo(rate,6);}
    expect([actor.idle!,actor.walk!,actor.run!].reduce((sum,a)=>sum+weight(a),0)).toBeCloseTo(1,6);
  }expect(live).toBeGreaterThan(0);};
  try{
    move(0,18);move(MOTOR.walk,60);expect(weight(actor.walk!)).toBeCloseTo(1,6);
    stop(.12,4); // Interrupt a natural Walk→Idle fade before it finishes.
    move(MOTOR.run,60);expect(weight(actor.run!)).toBeCloseTo(1,6);
    move(MOTOR.walk,60);expect(weight(actor.walk!)).toBeCloseTo(1,6);
    // A Run episode has not yet reached a fully settled Idle. Its later
    // outgoing Walk cadence must remain precisely the original rate.
    stop(1,13);expect(weight(actor.idle!)).toBeCloseTo(1,6);
    move(0,18);
    move(MOTOR.walk,60);expect(weight(actor.walk!)).toBeCloseTo(1,6);
    // The complete Idle resets the earlier Run episode.
    stop(.12,13);expect(weight(actor.idle!)).toBeCloseTo(1,6);
  }finally{rig.dispose();mixer.stopAllAction();mixer.uncacheRoot(group);}
});

test('Career wet turns brace both arms and slow foot cadence without moving planted toes or changing the rig',async()=>{
  const gltf=await loadHija();
  const group=normalizePlayableHuman(clone(gltf.scene)),bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group),rig=new FirstPersonBody(new T.Scene());
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:0,z:0,speed:9,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody();
  body.travelZ=-9;
  try{
    for(let i=0;i<30;i++){
      player.z-=9/60;
      rig.update(actor,player,body,(i+1)/60,1/60,undefined,false);
    }
    const sample=(skid:number)=>{
      body.lawnSkid=skid;
      rig.update(actor,player,body,.5,0,undefined,false);
      const point=(key:string)=>bones.get(key)!.getWorldPosition(new T.Vector3());
      return {rate:clips.Run.getEffectiveTimeScale(),wrists:['lefthand','righthand'].map(point),
        toes:['lefttoebase','righttoebase'].map(point)};
    };
    const dry=sample(0),skid=sample(.8),restored=sample(0);
    expect(skid.rate).toBeLessThan(dry.rate);
    expect(restored.rate).toBeCloseTo(dry.rate,6);
    for(const side of [0,1]){
      expect(skid.wrists[side].distanceTo(dry.wrists[side])).toBeGreaterThan(.04);
      expect(skid.toes[side].distanceTo(dry.toes[side])).toBeLessThan(.001);
      expect(restored.wrists[side].distanceTo(dry.wrists[side])).toBeLessThan(.001);
    }
  }finally{rig.dispose();mixer.stopAllAction();mixer.uncacheRoot(group);}
},60000);
