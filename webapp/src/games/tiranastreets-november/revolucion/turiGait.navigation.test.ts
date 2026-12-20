// @vitest-environment node
import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader,type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {humanoidBones} from '../street-career/humanoidRig.mjs';
import {humanoidPalmPoint} from '../street-career/humanoidHands.mjs';
import {arcadeGrip} from './arcadeGrip.mjs';
import {kits} from './arcade.mjs';
import {selectedPlayerUrl} from '../playerCatalog.mjs';
import {loadTuri} from './turi';
import {createTuriGait} from './turiGait';
import {createTuriFootwork} from './turiFootwork';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

let template: GLTF | undefined;
function loadLocalAssets(){
  // Use the playable mesh, skeleton, clips and final pose stack in Node.
  vi.stubGlobal('window',{location:{href:'https://example.test/'}});
  vi.stubGlobal('Image',class {async decode(){}});
  const context=new Proxy({}, {get:()=>()=>({addColorStop(){}})});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})});
  vi.stubGlobal('fetch',async (href:string)=>{
    const path=new URL(href,window.location.href).pathname;
    expect(path).toBe(selectedPlayerUrl());
    return new Response(readFileSync(new URL('../../../../public'+path,import.meta.url)));
  });
  const parse=GLTFLoader.prototype.parseAsync;
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(async function(this:GLTFLoader,bytes,path){
    // Decode the real GLB and measure bind-space mesh bounds once. Each
    // actor still gets its own skeleton, materials and animation mixer.
    if (!template) {
      this.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
      template=await parse.call(this,bytes,path);
      template.scene.updateMatrixWorld(true);
      new T.Box3().setFromObject(template.scene);
    }
    const scene=clone(template.scene) as T.Group;
    scene.traverse(mesh=>{
      if (mesh instanceof T.Mesh) mesh.material=Array.isArray(mesh.material)
        ? mesh.material.map(m=>m.clone()) : mesh.material.clone();
    });
    return {...template,scene,scenes:[scene]};
  });
  vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
}

async function avatar(){
  const actor=await loadTuri();
  const bones=humanoidBones(actor.group);
  const point=(joint:string)=>bones.get(joint)!.getWorldPosition(new T.Vector3());
  const step=(speed:number,lean=0,brace=0,dt=1/60)=>{
    actor.animate(dt,speed/7.6,false,false,-1,-1,-1,false,-1,false,brace,-1,false,0,undefined,null,lean);
  };
  return {actor,point,step};
}

it('keeps foot travel in step with the city and eases both hands through starts, turns and stops',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  try{
    const hands=()=>[point('lefthand'),point('righthand')];
    for(let i=0;i<35;i++)step(0);
    for(const speed of [1.5,4.2,7.6,0]){
      let prior=hands(),plant=0,samples=0,peak=0;
      const toes=[point('lefttoebase'),point('righttoebase')];
      for(let i=0;i<120;i++){
        step(speed,i<15?1:i<30?-1:0);
        const next=hands();
        if(i<16)peak=Math.max(peak,...next.map((p,j)=>p.distanceTo(prior[j])));
        prior=next;
        for(const [j,side] of ['left','right'].entries()){
          const toe=point(side+'toebase'),before=toes[j];
          if(i>32 && before.y<.069 && toe.y<.069){
            plant+=(toe.z-before.z)*60;
            samples++;
          }
          toes[j]=toe;
        }
      }
      expect(samples).toBeGreaterThan(20);
      expect(Math.abs(plant/samples-speed)).toBeLessThan(Math.max(.14,speed*.09));
      expect(peak).toBeLessThan(.2);
      expect(actor.group.position.toArray()).toEqual([0,0,0]);
    }
  }finally{actor.dispose();}
},20_000);

it('low stance keeps the animated soles in place and restores both legs on release',async()=>{
  loadLocalAssets();
  const neutral=await avatar(), low=await avatar();
  try{
    const soles=['leftfoot','rightfoot','lefttoebase','righttoebase'];
    let drift=0, handStep=0;
    const hand=low.point('righthand');
    for(let i=0;i<60;i++){
      neutral.step(1.6);
      low.step(1.6,0,i>=12 && i<40 ? .56 : 0);
      const position=low.point('righthand');
      handStep=Math.max(handStep,position.distanceTo(hand));
      hand.copy(position);
      for(const key of soles)drift=Math.max(drift,low.point(key).distanceTo(neutral.point(key)));
      if(i===34){
        expect(neutral.point('hips').y-low.point('hips').y).toBeCloseTo(.09,4);
        const paused=['hips','leftleg','leftfoot','righthand','head'].map(k=>[k,low.point(k)] as const);
        for(let j=0;j<10;j++)low.step(1.6,0,.56,0);
        for(const [key,p] of paused)expect(low.point(key).distanceTo(p),key).toBeLessThan(1e-5);
      }
    }
    expect(handStep).toBeLessThan(.17);
    expect(drift).toBeLessThan(.002);
    for(const key of ['hips','leftleg','rightleg',...soles])
      expect(low.point(key).distanceTo(neutral.point(key)),key).toBeLessThan(.0001);
  }finally{low.actor.dispose();neutral.actor.dispose();}
},20_000);

it('shares one phase at different render rates and gives both feet to a slip or a seated pose',()=>{
  function motion(fps:number){
    const mixer=new T.AnimationMixer(new T.Group());
    const clip=(name:string,frames:number)=>mixer.clipAction(new T.AnimationClip(name,frames/30,[])).play();
    const walk=clip('Walk',31),run=clip('Run',19);
    const sample=createTuriGait(walk,run);
    for(let i=0;i<fps;i++){
      sample(1/fps,.55,0,0,false);
      mixer.update(1/fps);
    }
    const pose=sample(0,1,0,-1,false);
    expect(pose.moving).toBe(1);
    expect(pose.turn).toBe(0);
    expect(walk.getEffectiveWeight()+run.getEffectiveWeight()).toBeCloseTo(1,6);
    expect(run.getEffectiveWeight()).toBeGreaterThan(.2);
    expect(walk.getEffectiveWeight()).toBeGreaterThan(.1);
    const phase=walk.time/walk.getClip().duration;
    expect(run.time/run.getClip().duration).toBeCloseTo(phase,6);
    for(let i=0;i<fps/2;i++)sample(1/fps,.55,0,1,false);
    expect(pose.turn).toBeGreaterThan(.99);
    sample(1/fps,.55,0,-1,false);
    expect(pose.turn).toBeGreaterThan(0);
    for(let i=0;i<fps/2;i++)sample(1/fps,.55,0,-1,false);
    expect(pose.turn).toBeLessThan(-.99);
    sample(1/fps,1,1,0,false);
    expect(walk.getEffectiveWeight()+run.getEffectiveWeight()).toBe(0);
    sample(1/fps,1,0,1,true);
    expect(walk.getEffectiveWeight()+run.getEffectiveWeight()).toBe(0);
    return phase;
  }
  expect(Math.abs(motion(30)-motion(120))).toBeLessThan(.025);
});

it('tracks a sidestep and a retreat in world space with no crossing boots or pause drift',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  const parent=new T.Group();
  parent.add(actor.group);
  parent.rotation.y=.68;
  const local=(joint:string)=>actor.group.worldToLocal(point(joint));
  try{
    for(let i=0;i<30;i++)step(0);
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[.6,.8],[0,-1]]){
      let drift=0, contacts=0, minimum=1, peak=0;
      const feet=['leftfoot','rightfoot'];
      const previous=feet.map(local), toes=['lefttoebase','righttoebase'].map(local);
      for(let i=0;i<120;i++){
        actor.group.position.x+=dx*1.5/60;
        actor.group.position.z+=dz*1.5/60;
        step(1.5);
        const left=local('leftfoot'), right=local('rightfoot');
        minimum=Math.min(minimum,right.x-left.x);
        for(const [j,side] of ['left','right'].entries()){
          const toe=local(side+'toebase');
          const prior=toes[j];
          if(i>30 && toe.y<.069 && prior.y<.069){
            drift-=60*((toe.x-prior.x)*dx+(toe.z-prior.z)*dz);
            contacts++;
          }
          const foot=j?right:left;
          peak=Math.max(peak,foot.distanceTo(previous[j]));
          previous[j]=foot;toes[j]=toe;
        }
      }
      expect(contacts).toBeGreaterThan(20);
      expect(Math.abs(drift/contacts-1.5)).toBeLessThan(.28);
      expect(minimum).toBeGreaterThan(.09);
      expect(peak).toBeLessThan(.15);
      for(let i=0;i<8;i++)step(1.5,0,0,0);
      feet.forEach((joint,j)=>expect(previous[j].distanceTo(local(joint))).toBeLessThan(1e-5));
    }
  }finally{actor.dispose();}
},30_000);

it('lifts alternate boots in a stationary turn and settles back on the unmodified clip',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  try{
    // Compare consecutive loops of the exact same GLB idle.
    const frames=Math.round(actor.broadcast.idle.duration*60);
    const keys=['leftfoot','rightfoot','hips','head'];
    const neutral=Array.from({length:frames},()=>{
      step(0);
      return keys.map(point);
    });
    const heights=[0,0];
    let both=0;
    for(let i=0;i<frames;i++){
      if(i>=20&&i<120)actor.group.rotation.y+=.045;
      step(0);
      const left=point(keys[0]).y-neutral[i][0].y;
      const right=point(keys[1]).y-neutral[i][1].y;
      heights[0]=Math.max(heights[0],left);
      heights[1]=Math.max(heights[1],right);
      both=Math.max(both,Math.min(left,right));
    }
    expect(Math.min(...heights)).toBeGreaterThan(.045);
    expect(both).toBeLessThan(.01);
    for(const [j,key] of keys.entries()){
      const local=actor.group.worldToLocal(point(key));
      expect(local.distanceTo(neutral[frames-1][j])).toBeLessThan(.0001);
    }
  }finally{actor.dispose();}
},30_000);

it('uses city displacement after a rebase, ignores teleports and suppresses turn steps with reduced motion',()=>{
  const street=new T.Group(), model=new T.Group();
  street.add(model);
  const sample=createTuriFootwork(model), dt=1/60;
  sample(dt,0,true,false);
  for(let i=0;i<12;i++){
    model.position.x+=.025;
    sample(dt,1,true,false);
  }
  const before={...sample(0,1,true,false)};
  expect(before.x).toBeGreaterThan(.95);
  street.rotation.y=1.8; street.position.z=-300;
  model.rotation.y=-street.rotation.y;
  street.worldToLocal(model.position);
  const rebase=sample(0,1,true,false);
  expect(rebase.pivot).toBe(0);
  expect(rebase.x).toBeCloseTo(before.x,5);
  model.position.x+=200;
  expect(sample(dt,1,true,false)).toMatchObject({x:0,z:1,pivot:0});
  for(let i=0;i<12;i++){
    model.rotation.y+=.047;
    expect(sample(dt,0,true,true).pivot).toBe(0);
  }
  model.rotation.y+=.047;
  expect(sample(dt,0,true,false).pivot).toBeGreaterThan(.1);
  expect(sample(dt,0,false,false)).toMatchObject({x:0,z:1,pivot:0});
});

it('raises both real Turi wrists smoothly to sync, while base foot placement stays unchanged', async()=>{
  loadLocalAssets();
  const active=await avatar(), neutral=await avatar();
  try {
    const wristNames=['lefthand','righthand'];
    const footNames=['lefttoebase','righttoebase'];
    const sample=(signal:number)=>{
      active.actor.animate(1/60,0,false,false,-1,-1,-1,false,-1,false,0,-1,false,0,undefined,null,0,signal);
      neutral.step(0);
    };
    for (let i=0;i<40;i++) sample(0);
    let prior=wristNames.map(active.point);
    let wristStep=0, footDrift=0;
    for(let i=0;i<60;i++) {
      sample(i/61+.01);
      const wrists=wristNames.map(active.point);
      wristStep=Math.max(wristStep,...wrists.map((p,j)=>p.distanceTo(prior[j])));
      footDrift=Math.max(footDrift,...footNames.map(name=>active.point(name).distanceTo(neutral.point(name))));
      prior=wrists;
    }
    for(const name of wristNames) expect(active.point(name).y-neutral.point(name).y).toBeGreaterThan(.14);
    expect(wristStep).toBeLessThan(.17);
    expect(footDrift).toBeLessThan(.035);
    for(let i=0;i<60;i++) sample(0);
    for(const name of wristNames) expect(active.point(name).distanceTo(neutral.point(name))).toBeLessThan(.03);
  } finally {
    active.actor.dispose();
    neutral.actor.dispose();
  }
},20_000);

it('plants the supporting toe in both turning directions and matches lateral stride to pace',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  try{
    const toes=['lefttoebase','righttoebase'];
    for(const [speed,turn] of [[0,2.5],[0,-2.5],[0,.9],[0,-.9],[1.5,0],[-1.5,0]]){
      for(let i=0;i<40;i++)step(0);
      const previous=toes.map(point);
      let slip=0, contacts=0;
      for(let i=0;i<120;i++){
        actor.group.rotation.y+=turn/60;
        actor.group.translateX(speed/60);
        step(Math.abs(speed));
        for(const [j,key] of toes.entries()){
          const toe=point(key), before=previous[j];
          // Absolute ground-plane travel avoids cancellation when Turi
          // skates in one direction and then pulls the boot back.
          if(i>20 && toe.y<.069 && before.y<.069){
            slip+=Math.hypot(toe.x-before.x,toe.z-before.z);
            contacts++;
          }
          previous[j]=toe;
        }
      }
      const label=`${speed} m/s, ${turn} rad/s`;
      expect(contacts,label).toBeGreaterThan(60);
      expect(60*slip/contacts,label).toBeLessThan(speed ? .45 : .21);
    }
  }finally{actor.dispose();}
},30_000);

it('holds a sidestep through duplicate frames and reverses a turn on the same support leg',()=>{
  const model=new T.Group(), sample=createTuriFootwork(model), dt=1/120;
  sample(dt,0,true,false);
  for(let i=0;i<40;i++){
    model.position.x+=.025;
    sample(dt,1,true,false);
    const duplicate=sample(dt,1,true,false);
    if(i>25)expect(duplicate.x).toBeGreaterThan(.99);
  }
  for(let i=0;i<60;i++)sample(dt,0,true,false);
  for(let i=0;i<40;i++){
    model.rotation.y+=.03;
    sample(dt,0,true,false);
    sample(dt,0,true,false);
  }
  const before={...sample(0,0,true,false)};
  expect(before.transfer).toBeGreaterThan(.99);
  model.rotation.y-=.03;
  const reversed=sample(dt,0,true,false);
  expect(reversed.phase).toBeLessThan(before.phase);
  expect(reversed.transfer).toBeGreaterThan(.99);
  expect(sample(dt,0,true,true).transfer).toBe(0);
  expect(sample(dt,0,false,false).transfer).toBe(0);
});

it('keeps Turi grounded through both call accents and releases the raised hand after an interruption',async()=>{
  loadLocalAssets();
  const {actor,point}=await avatar(), rest=await avatar();
  try {
    for(let i=0;i<40;i++) {
      actor.animate(1/60,0,false);
      rest.step(0);
    }
    const samples:number[]=[];
    for(let i=0;i<=120;i++) {
      actor.animate(1/60,0,true,false,-1,-1,-1,false,-1,false,0,-1,false,0,undefined,null,0,0,i/120);
      rest.step(0);
      if(i%30===0) samples.push(point('righthand').y-point('rightarm').y);
      expect(point('righttoebase').distanceTo(rest.point('righttoebase'))).toBeLessThan(.035);
    }
    expect(Math.min(samples[1],samples[3])-samples[2]).toBeGreaterThan(.065);
    for (let i=0;i<60;i++) {
      actor.animate(1/60,0,false);
      rest.step(0);
    }
    expect(point('righthand').distanceTo(rest.point('righthand'))).toBeLessThan(.025);
  } finally {
    actor.dispose();
    rest.actor.dispose();
  }
},20_000);

it('keeps alternating toe contacts through a slow walk, shuffle and sprint',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  try {
    const toes=['lefttoebase','righttoebase'];
    for (const [speed,side,maxSlide] of [[.5,0,.18],[1.5,1,.28],[5.2,0,.7],[7.6,1,1.6]]) {
      let slide=0, contacts=0;
      const lifted=[0,0], previous=toes.map(point);
      for (let frame=0;frame<180;frame++) {
        actor.group.position.x+=side*speed/60;
        actor.group.position.z-=(1-side)*speed/60;
        step(speed);
        for (const [i,key] of toes.entries()) {
          const toe=point(key), last=previous[i];
          if (frame>35) {
            lifted[i]=Math.max(lifted[i],toe.y);
            if (toe.y<.069 && last.y<.069) {
              slide+=Math.hypot(toe.x-last.x,toe.z-last.z);
              contacts++;
            }
          }
          previous[i]=toe;
        }
      }
      expect(contacts).toBeGreaterThan(20);
      expect(Math.min(...lifted)).toBeGreaterThan(.14);
      expect(60*slide/contacts,speed+' m/s').toBeLessThan(maxSlide);
    }
  } finally { actor.dispose(); }
},30_000);

it('moves the prop with the hand through interrupted selections and releases at the simulated point',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  const street=new T.Group();
  street.rotation.y=.76;
  street.add(actor.group);
  actor.group.rotation.y=-.49;
  const hands=humanoidBones(actor.group);
  const atPalm=()=>street.worldToLocal(humanoidPalmPoint(hands,'right'));
  try {
    for(let i=0;i<30;i++) step(2.8);
    let previous=['lefthand','righthand'].map(point);
    let peak=0, reach=0;
    for(const [selected,frames] of [['chalk',5],['ink',18],['pad',15],['nova',18],[null,20]] as const) {
      const state={selected};
      for(let i=0;i<frames;i++) {
        step(2.8);
        actor.arcade(state,false);
        const next=['lefthand','righthand'].map(point);
        peak=Math.max(peak,...next.map((p,j)=>p.distanceTo(previous[j])));
        reach=Math.max(reach,actor.carryOffset.length());
        if(selected==='chalk' || selected==='ink') {
          const grip=arcadeGrip(state);
          const target=new T.Vector3(grip.right,grip.height,-grip.forward)
            .applyQuaternion(actor.group.quaternion).add(actor.carryOffset);
          expect(target.distanceTo(atPalm())).toBeLessThan(.14);
        }
        if(i===4){
          const frozen=actor.carryOffset.clone();
          for(let k=0;k<3;k++){
            step(2.8,0,0,0);
            actor.arcade(state,false);
          }
          expect(actor.carryOffset.distanceTo(frozen)).toBeLessThan(1e-5);
          expect(point('righthand').distanceTo(next[1])).toBeLessThan(1e-5);
        }
        previous=next;
      }
      if(frames>15)expect(actor.carryOffset.length()).toBe(0);
    }
    expect(peak).toBeLessThan(.18);
    expect(reach).toBeGreaterThan(.22);
    step(2.8);
    actor.arcade({selected:'chalk',action:{kind:'chalk',...kits.chalk,age:kits.chalk.wind}},false);
    expect(actor.carryOffset.length()).toBe(0);
  } finally { actor.dispose(); }
},20_000);

it('cradles a pass during movement, opens through release and lifts the cheer bat without wrist flips',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  const bones=humanoidBones(actor.group);
  const wrist=()=>bones.get('righthand')!.getWorldQuaternion(new T.Quaternion());
  try {
    for(const speed of [0,3.5]) {
      for(let i=0;i<35;i++)step(speed);
      for(const cheer of [false,true]) {
        let prev=wrist(), peak=0;
        const palms:T.Vector3[]=[];
        const frames=cheer ? 142 : 74;
        for(let i=0;i<frames;i++){
          const age=i/60, active=cheer && age<2.1;
          actor.animate(1/60,speed/7.6,active,false,cheer ? -1 : age,active ? age : -1);
          const next=wrist();
          peak=Math.max(peak,prev.angleTo(next));
          prev=next;
          palms.push(actor.handPosition(new T.Vector3()));
        }
        expect(peak).toBeLessThan(.65);
        if(cheer) {
          expect(palms[15].y-palms[30].y).toBeGreaterThan(.075);
          expect(point('righthand').y).toBeLessThan(point('rightarm').y);
        } else {
          // The ball can wait here indefinitely before the player passes.
          expect(palms[12].z).toBeLessThan(-.23);
          expect(palms[12].y).toBeGreaterThan(1);
          expect(palms[25].z).toBeLessThan(palms[12].z-.16);
          expect(palms[28].y).toBeGreaterThan(palms[21].y+.09);
        }
      }
    }
  } finally { actor.dispose(); }
},20_000);

it('supports both heels through a stretcher turn and restores the walking rig on discharge',async()=>{
  loadLocalAssets();
  const {actor,point,step}=await avatar();
  const reference=await avatar();
  try {
    for(let i=0;i<45;i++){ step(6); reference.step(6); }
    for (let i=0;i<90;i++) {
      step(0);
      reference.step(0);
      actor.group.rotation.set(Math.PI/2,i*.017,0,'YXZ');
      actor.group.position.set(2,.85,-3);
      actor.restOnCot();
      for(const side of ['left','right']) {
        const local=actor.group.worldToLocal(point(side+'foot'));
        expect(Math.abs(local.z-.047)).toBeLessThan(.04);
        expect(Math.abs(local.x)).toBeLessThan(.18);
      }
      actor.group.rotation.set(0,0,0,'XYZ');
      actor.group.position.set(0,0,0);
    }
    step(3);
    reference.step(3);
    for (const joint of ['leftfoot','rightfoot','hips'])
      expect(point(joint).distanceTo(reference.point(joint))).toBeLessThan(.001);
  } finally { actor.dispose(); reference.actor.dispose(); }
});
