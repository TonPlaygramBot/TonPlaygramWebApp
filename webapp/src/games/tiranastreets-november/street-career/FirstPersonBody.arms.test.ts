import {readFile} from 'node:fs/promises';
import {expect,test} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {FirstPersonBody} from './FirstPersonBody';
import {createBody} from './playerCore.mjs';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {ROYALE_DEFAULT_LOADOUT} from '../battle-royale/royaleStarter.mjs';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';
import type {BodyState} from './StreetSimulation.mjs';

async function avatar(firstPerson=true){
  const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi-b-hija-c99d2b79.glb',import.meta.url));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Replace Three's WebP plug-in before its browser-only image probe.
  loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const group=normalizePlayableHuman(gltf.scene),bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle,walk:clips.Walk,run:clips.Run} as Actor;
  const player={x:3,z:-6,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody() as BodyState;
  const rig=new FirstPersonBody(new T.Scene());
  const cache=(rig as unknown as {models:Map<string,T.Group>}).models;
  cache.set(ROYALE_DEFAULT_LOADOUT[0],new T.Group());
  let time=0;
  const frame=(dt=1/60,royale=false,pickup?:number)=>{
    time+=dt;
    rig.update(actor,player,body,time,dt,undefined,firstPerson,undefined,undefined,royale,pickup);
  };
  for(let i=0;i<30;i++)frame();
  const hand=(side:string)=>bones.get(side+'hand')!.getWorldPosition(new T.Vector3());
  return {actor,bones,rig,body,player,frame,hand,now:()=>time};
}

test('Turi eases out of idle, freezes mid-transition and resumes the live clip after interruption',async()=>{
  const {rig,body,frame,hand,now}=await avatar();
  const idle=await avatar();
  try{
    const start=hand('right');
    body.interaction='interacting';
    body.action={kind:'interacting',start:now(),duration:.6};
    frame();
    const first=hand('right');
    expect(first.distanceTo(start)).toBeLessThan(.09);
    for(let i=0;i<4;i++)frame();
    const reaching=hand('right');
    expect(reaching.distanceTo(start)).toBeGreaterThan(.15);
    frame(0);
    expect(hand('right').distanceTo(reaching)).toBeLessThan(1e-5);
    body.action=null;
    body.interaction='free';
    frame();
    expect(hand('right').distanceTo(reaching)).toBeLessThan(.09);
    for(let i=0;i<14;i++)frame();
    // The authored idle keeps playing during an interaction.
    while(idle.now()<now())idle.frame();
    expect(hand('right').distanceTo(idle.hand('right'))).toBeLessThan(1e-5);
  }finally{rig.dispose();idle.rig.dispose();}
});

test('a cached Career item eases in, follows the walk clip, and settles when travel is blocked',async()=>{
  const {rig,body,player,frame,hand}=await avatar();
  try{
    const start=hand('right');
    player.weapon=ROYALE_DEFAULT_LOADOUT[0];
    frame();
    expect(hand('right').distanceTo(start)).toBeLessThan(.08);
    for(let i=0;i<20;i++)frame();
    expect(hand('right').distanceTo(start)).toBeGreaterThan(.15);
    expect(rig.weapon.visible).toBe(true);
    const stride=(rig as unknown as {heldStride:T.Vector3}).heldStride;
    player.speed=2.8;
    body.travelZ=-player.speed;
    const swing:number[]=[];
    for(let i=0;i<60;i++){
      frame();
      swing.push(stride.x);
    }
    expect(Math.min(...swing)).toBeLessThan(-.005);
    expect(Math.max(...swing)).toBeGreaterThan(.005);
    body.travelZ=0;
    for(let i=0;i<24;i++)frame();
    expect(stride.length()).toBeLessThan(.0001);
  }finally{rig.dispose();}
});

test('Royale pickup blends the left arm alone and can be cancelled without snapping',async()=>{
  const {rig,body,frame,hand,now}=await avatar();
  try{
    const left=hand('left'),right=hand('right'),pickup=now();
    frame(1/60,true,pickup);
    expect(hand('left').distanceTo(left)).toBeLessThan(.09);
    expect(hand('right').distanceTo(right)).toBeLessThan(.025);
    for(let i=0;i<12;i++)frame(1/60,true,pickup);
    const reach=hand('left');
    expect(reach.distanceTo(left)).toBeGreaterThan(.15);
    body.wall=0;
    frame(1/60,true,pickup);
    expect(hand('left').distanceTo(reach)).toBeLessThan(.09);
  }finally{rig.dispose();}
});

test('carried items preserve the current mixture on a fast Walk to Run interruption',async()=>{
  const {actor,rig,body,player,frame}=await avatar();
  try {
    player.weapon=ROYALE_DEFAULT_LOADOUT[0];
    for(let i=0;i<15;i++)frame();
    player.speed=2;
    body.travelZ=-2;
    for(let i=0;i<6;i++)frame();
    const idle=actor.idle!.getEffectiveWeight();
    expect(idle).toBeGreaterThan(0);
    expect(idle).toBeLessThan(.6);
    player.speed=5;
    body.travelZ=-5;
    frame();
    expect(actor.idle!.getEffectiveWeight()).toBeLessThan(idle);
    expect([actor.idle!,actor.walk!,actor.run!].reduce((sum,clip)=>sum+clip.getEffectiveWeight(),0)).toBeCloseTo(1,6);
  }finally{rig.dispose();}
});

for(const royale of [false,true])test('Turi plants both boots in guard and faces the view during lateral movement, Royale '+royale,async()=>{
  const {actor,bones,rig,body,player,frame,now}=await avatar(false);
  const point=(name:string)=>actor.group.worldToLocal(bones.get(name)!.getWorldPosition(new T.Vector3()));
  const dt=1/60, start=actor.group.position.y;
  try{
    body.guard=true;
    frame(dt,royale);
    expect(Math.abs(actor.group.position.y-start)).toBeLessThan(.01);
    for(let i=0;i<18;i++)frame(dt,royale);
    const planted=['leftfoot','rightfoot'].map(point);
    expect(planted[0].x-planted[1].x).toBeGreaterThan(.25);
    expect(planted[0].z-planted[1].z).toBeGreaterThan(.18);
    expect(start-actor.group.position.y).toBeGreaterThan(.045);
    for(const pitch of [-1.2,1.2,0]){
      body.pitch=pitch;
      frame(dt,royale);
      for(const [i,side] of ['left','right'].entries()){
        expect(point(side+'foot').distanceTo(planted[i])).toBeLessThan(.001);
        expect(point(side+'hand').z).toBeGreaterThan(.17);
        expect(point(side+'hand').x*(i?-1:1)).toBeGreaterThan(.08);
        const gap=point(side+'handthumb4').distanceTo(point(side+'handindex4'));
        expect(gap).toBeGreaterThan(.014);
        expect(gap).toBeLessThan(.021);
      }
    }
    const snapshot=['hips','leftfoot','righttoebase','leftarm','righthand','head'];
    const poses=snapshot.map(point);
    for(let i=0;i<6;i++)frame(0,royale);
    snapshot.forEach((joint,i)=>expect(point(joint).distanceTo(poses[i])).toBeLessThan(.0001));

    body.travelX=player.speed=2;
    for(let i=0;i<32;i++)frame(dt,royale);
    expect(Math.cos(actor.group.rotation.y-body.yaw)).toBeCloseTo(-1,5);
    expect(actor.walk!.getEffectiveWeight()).toBeCloseTo(1);
    body.guard=false;
    body.action={kind:'punch',hand:1,active:.16,start:now(),duration:.42};
    for(let i=0;i<14;i++)frame(dt,royale);
    expect(actor.walk!.getEffectiveWeight()).toBeCloseTo(1);
    expect(Math.cos(actor.group.rotation.y-body.yaw)).toBeCloseTo(-1,5);
    body.action=null;
    body.travelX=player.speed=0;
    for(let i=0;i<24;i++)frame(dt,royale);
    expect(actor.group.position.y).toBeCloseTo(start,5);
  }finally{rig.dispose();}
});

test.each([false,true])('Turi keeps the authored fingertip curl between unchanged Idle keys (eye view %s)',async eye=>{
  const {actor,bones,rig,frame,body}=await avatar(eye);
  try{
    const joint=bones.get('righthandring3')!;
    const track=actor.idle!.getClip().tracks.find(t=>t.name===joint.name+'.quaternion')!;
    const authored=new T.Quaternion().fromArray(track.values).normalize();
    const check=()=>expect(joint.quaternion.clone().normalize().angleTo(authored)).toBeLessThan(1e-5);
    for(let i=0;i<20;i++){frame();check();}
    body.guard=true;
    for(let i=0;i<18;i++)frame();
    expect(joint.quaternion.clone().normalize().angleTo(authored)).toBeGreaterThan(.05);
    body.guard=false;
    for(let i=0;i<18;i++)frame();
    check();
    frame(0);
    check();
  }finally{rig.dispose();}
});
