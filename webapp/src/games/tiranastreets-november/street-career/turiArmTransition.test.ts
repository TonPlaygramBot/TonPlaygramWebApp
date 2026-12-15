import {readFile} from 'node:fs/promises';
import {expect,test} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';
import {ROYALE_DEFAULT_LOADOUT} from '../battle-royale/royaleStarter.mjs';
import {FirstPersonBody} from './FirstPersonBody';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {mapTuriHandAnatomy,humanoidPalmPoint} from './humanoidHands.mjs';
import {createBody} from './playerCore.mjs';
import {TuriArmTransition} from './turiArmTransition';

async function avatar(){
  const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb',import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Replace Three's WebP plug-in before its browser-only image probe.
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const group=normalizePlayableHuman(gltf.scene);
  const bones=mapTuriHandAnatomy(humanoidBones(group));
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:-3,z:6,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(),rig=new FirstPersonBody(new T.Scene());
  const palms=()=>[humanoidPalmPoint(bones,'right'),humanoidPalmPoint(bones,'left')];
  return {actor,body,player,bones,palms,rig,loader};
}

test('Turi lifts a pocket prop, returns to the walking clip, reaches out and settles',async()=>{
  const {actor,body,player,bones,palms,rig}=await avatar();
  let time=1,previous=palms();
  const chest=new T.Vector3();
  function step(frames:number){
    const start=previous;
    let peak=0,first=0,gap=0,clearance=Infinity;
    for(let i=0;i<frames;i++){
      time+=1/60;
      rig.update(actor,player,body,time,1/60,undefined,false);
      const hands=palms();
      const step=Math.max(...hands.map((p,i)=>p.distanceTo(previous[i])));
      peak=Math.max(peak,step);
      if(!i)first=step;
      previous=hands;
      if(player.weapon){
        expect(rig.weapon.visible).toBe(true);
        gap=Math.max(gap,hands[0].distanceTo(rig.weapon.position));
        bones.get('spine1')!.getWorldPosition(chest);
        const point=rig.weapon.position;
        clearance=Math.min(clearance,Math.hypot(point.x-chest.x,point.z-chest.z));
      }
    }
    const travel=Math.max(...previous.map((p,i)=>p.distanceTo(start[i])));
    return {first,peak,travel,gap,clearance};
  }
  try{
    step(30);
    player.weapon='tomato';
    const lift=step(20);
    player.speed=2;
    body.travelZ=-2;
    const walk=step(30);
    player.weapon='';
    const lower=step(24);
    body.travelZ=player.speed=0;
    step(26);
    body.interaction='interacting';
    body.action={kind:'interacting',start:time,duration:.45};
    const reach=step(12);
    body.action=null;
    body.interaction='free';
    const recover=step(24);
    for(const motion of [lift,lower,reach,recover])expect(motion.travel).toBeGreaterThan(.40);
    for(const motion of [lift,walk]){
      // The fruit must stay in the hand and outside the torso during the entire lift.
      expect(motion.gap).toBeLessThan(.002);
      expect(motion.clearance).toBeGreaterThan(.17);
    }
    expect(walk.peak).toBeLessThan(.01);
    for(const motion of [lift,lower,reach,recover]){
      expect(motion.first).toBeLessThan(.08);
      expect(motion.peak).toBeLessThan(.18);
    }
  }finally{rig.dispose();}
});

test('the third-person starter model follows Turi’s hand through the transition and pause',async()=>{
  const {actor,body,player,bones,palms,rig,loader}=await avatar();
  const id=ROYALE_DEFAULT_LOADOUT[0];
  const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/weapons/'+id+'.glb',import.meta.url));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  // Reuse the cached display path with real local artwork and no network.
  const models=(rig as unknown as {models:Map<string,T.Group>}).models;
  models.set(id,scene);
  let time=1;
  const frame=(dt=1/60)=>{
    time+=dt;
    rig.update(actor,player,body,time,dt,undefined,false,undefined,undefined,true);
    return palms();
  };
  try{
    for(let i=0;i<30;i++)frame();
    const start=palms();
    player.weapon=id;
    const state=structuredClone({player,body});
    const offsets:T.Vector3[]=[];
    let peak=0,first=0,previous=start;
    for(let i=0;i<20;i++){
      const hands=frame();
      const shift=Math.max(...hands.map((p,j)=>p.distanceTo(previous[j])));
      if(!i)first=shift;
      peak=Math.max(peak,shift);
      previous=hands;
      expect(scene.parent).toBe(rig.weapon);
      expect(rig.weapon.visible).toBe(true);
      offsets.push(rig.weapon.worldToLocal(hands[0].clone()));
      if(i<3){
        // The prop hangs beside his hip until the hand clears his legs.
        expect(new T.Vector3(0,0,1).applyQuaternion(rig.weapon.quaternion).y).toBeLessThan(-.9);
      }
      if(i===5){
        const display=rig.weapon.position.clone();
        const paused=frame(0);
        for(const j of [0,1])expect(paused[j].distanceTo(hands[j])).toBeLessThan(.0001);
        expect(display.distanceTo(rig.weapon.position)).toBeLessThan(.0001);
      }
    }
    const drift=Math.max(...offsets.map(p=>p.distanceTo(offsets.at(-1)!)));
    expect(first).toBeLessThan(.08);
    expect(peak).toBeLessThan(.19);
    expect(previous[0].distanceTo(start[0])).toBeGreaterThan(.40);
    expect(drift).toBeLessThan(.002);
    // The shipped idle turns the shoulders far enough to put a rigid
    // camera-relative pose behind the chest. Check the full body turn.
    for(let i=0;i<110;i++){
      const hands=frame();
      const center=bones.get('leftarm')!.getWorldPosition(new T.Vector3());
      const direction=bones.get('rightarm')!.getWorldPosition(new T.Vector3()).sub(center);
      center.addScaledVector(direction,.5);
      const front=new T.Vector3(direction.z,0,-direction.x).normalize();
      const head=bones.get('head')!.getWorldPosition(new T.Vector3());
      for(const point of [...hands,rig.weapon.position]){
        expect(point.y).toBeLessThan(head.y-.13);
        expect(point.clone().sub(center).dot(front)).toBeGreaterThan(.18);
      }
    }
    expect({player,body}).toEqual(state);
  }finally{rig.dispose();}
});

test('the blend follows elapsed time, accepts interruptions and leaves head, spine and feet alone',()=>{
  function run(hz:number){
    const arm=new T.Bone(),wrist=new T.Bone(),finger=new T.Bone();
    const head=new T.Bone(),chest=new T.Bone(),foot=new T.Bone();
    const blend=new TuriArmTransition(new Map([
      ['rightarm',arm],['righthand',wrist],['righthandindex1',finger],
      ['head',head],['spine1',chest],['leftfoot',foot]
    ]));
    const frame=(dt:number,gesture:string,angle:number)=>{
      for(const b of [arm,wrist,finger,head,chest,foot])b.rotation.x=angle;
      blend.apply(dt,'Idle','',gesture);
      for(const b of [head,chest,foot])expect(b.rotation.x).toBe(angle);
      return [arm.rotation.x,wrist.rotation.x,finger.rotation.x];
    };
    frame(0,'',0);
    let half:number[]=[];
    for(let i=0;i<hz/10;i++)half=frame(1/hz,'interacting',1.4);
    for(const angle of half)expect(angle).toBeCloseTo(.7,6);
    for(const angle of frame(0,'interacting',1.4))expect(angle).toBeCloseTo(.7,6);
    for(const angle of frame(0,'',0))expect(angle).toBeCloseTo(.7,6);
    for(let i=0;i<hz/5;i++)frame(1/hz,'',0);
    expect(frame(1/hz,'',.25)).toEqual([.25,.25,.25]);
    blend.reset();
    expect(frame(0,'interacting',1.4)).toEqual([1.4,1.4,1.4]);
  }
  for(const hz of [30,60,120])run(hz);
});

test.each([false,true])('Hija keeps wrist bends and rolls bounded through idle, carry and walking (first person %s)',async firstPerson=>{
  const {actor,body,player,bones,rig}=await avatar();
  const id=ROYALE_DEFAULT_LOADOUT[0];
  (rig as unknown as {models:Map<string,T.Group>}).models.set(id,new T.Group());
  const hands=(['left','right'] as const).map(side=>{
    const hand=bones.get(side+'hand')!;
    return {side,hand,arm:bones.get(side+'forearm')!,axis:hand.position.clone().normalize(),
      inverseRest:hand.quaternion.clone().invert(),last:hand.quaternion.clone()};
  });
  let time=0,peakBend=0,peakTwist=0,peakChange=0;
  const position=new T.Vector3(),forearm=new T.Vector3(),palm=new T.Vector3();
  const relative=new T.Quaternion();
  function sample(count:number){
    for(let i=0;i<count;i++){
      time+=1/60;
      rig.update(actor,player,body,time,1/60,undefined,firstPerson,undefined,undefined,true);
      for(const {side,hand,arm,axis,inverseRest,last} of hands){
        hand.getWorldPosition(position);
        arm.getWorldPosition(forearm).sub(position).negate();
        humanoidPalmPoint(bones,side,palm).sub(position);
        peakBend=Math.max(peakBend,forearm.angleTo(palm));
        relative.copy(hand.quaternion).multiply(inverseRest);
        const projection=relative.x*axis.x+relative.y*axis.y+relative.z*axis.z;
        const twist=2*Math.atan2(Math.abs(projection),Math.abs(relative.w));
        peakTwist=Math.max(peakTwist,twist);
        peakChange=Math.max(peakChange,hand.quaternion.angleTo(last));
        last.copy(hand.quaternion);
      }
    }
  }
  try{
    sample(30);
    player.weapon='tomato';
    sample(24);
    player.weapon=id;
    sample(136);
    player.speed=2;
    body.travelZ=-2;
    sample(42);
    player.weapon='';
    sample(24);
    // Measure the visible knuckle line, with roll relative to each wrist's
    // own bind orientation. A reversed bend must fail even if contact holds.
    expect(peakBend).toBeLessThan(T.MathUtils.degToRad(35));
    expect(peakTwist).toBeLessThan(T.MathUtils.degToRad(28));
    expect(peakChange).toBeLessThan(T.MathUtils.degToRad(17));
  }finally{rig.dispose();}
});
