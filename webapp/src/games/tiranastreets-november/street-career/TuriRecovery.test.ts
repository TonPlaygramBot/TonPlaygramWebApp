import {readFile} from 'node:fs/promises';
import {expect,test} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {FirstPersonBody} from './FirstPersonBody';
import {StreetRenderer} from './StreetRenderer';
import {createBody} from './playerCore.mjs';
import {humanoidBones,normalizePlayableHuman} from './humanoidRig.mjs';
import {RoyaleReplay} from '../battle-royale/royaleReplay.mjs';
import type {Actor} from '../cityBaseRenderer';
import type {Player} from '../shared/engine.mjs';

async function avatar(){
  const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi.glb',import.meta.url));
  const loader=new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const group=normalizePlayableHuman(gltf.scene);
  const bones=humanoidBones(group);
  const mixer=new T.AnimationMixer(group);
  const clips=Object.fromEntries(gltf.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));
  const actor={model:'local-player',group,mixer,clips,idle:clips.Idle} as Actor;
  const player={x:3,z:-6,speed:0,health:100,lastDamage:-100,weapon:'',nextShot:0} as Player;
  const body=createBody(.7);
  body.y=2;
  const rig=new FirstPersonBody(new T.Scene());
  const height=(name:string)=>bones.get(name)!.getWorldPosition(new T.Vector3()).y-body.y;
  const frame=(time:number,dt=1/60,eye=false)=>rig.update(actor,player,body,time,dt,undefined,eye);
  return {actor,rig,group,body,player,frame,height};
}

test('grounded Career Turi bends then settles, stays still while paused and stands at respawn',async()=>{
  const {rig,group,player,frame,height}=await avatar();
  try{
    for(let i=0;i<18;i++)frame(i/60);
    expect(height('head')).toBeGreaterThan(1.4);
    player.health=0;
    player.lastDamage=1;
    for(let i=0;i<=30;i++){
      frame(1+i/60);
      expect(group.visible).toBe(true);
      expect([group.position.x,group.position.z]).toEqual([player.x,player.z]);
      if(i===15)expect(height('head')).toBeGreaterThan(.65);
    }
    const down=height('head');
    expect(down).toBeGreaterThan(.09);
    expect(down).toBeLessThan(.23);
    expect(height('leftleg')-height('rightleg')).toBeGreaterThan(.12);
    for(let i=0;i<8;i++)frame(1.5,0);
    expect(height('head')).toBeCloseTo(down,5);
    frame(1.5,0,true);
    expect(group.visible).toBe(false);
    frame(1.5,0,false);
    expect(group.visible).toBe(true);
    expect(height('head')).toBeCloseTo(down,5);
    player.health=100;
    player.lastDamage=5;
    for(let i=0;i<=30;i++)frame(5+i/60);
    expect(height('head')).toBeGreaterThan(1.4);
  }finally{rig.dispose();}
});

test('Royale replay keeps the recorded player upright until impact, then settles with the game clock frozen',async()=>{
  const {actor,rig,group,body,player,height}=await avatar();
  try{
    const replay=new RoyaleReplay();
    const point={x:player.x,y:body.y,z:player.z};
    expect(replay.start(2,point,{id:'other',x:2,y:2,z:3})).toBe(true);
    const state={elapsed:2,players:{local:{...player,health:0}},cars:[]};
    const original=structuredClone(state);
    const present=(StreetRenderer.prototype as any).presentLocalPlayer;
    function draw(){
      const renderer={simulation:{body},bodyRig:rig,pavement:{reset(){}},royaleReplay:replay.frame()};
      present.call(renderer,actor,state,'local',0);
      expect(group.visible).toBe(true);
      expect(state).toEqual(original);
      return height('head');
    }
    for(let pass=0;pass<2;pass++){
      if(pass)expect(replay.replayOnce()).toBe(true);
      expect(draw()).toBeGreaterThan(1.4);
      for(let i=0;i<6;i++)replay.step(.1);
      expect(replay.frame()?.impactAge).toBeCloseTo(.2);
      const halfway=draw();
      expect(halfway).toBeGreaterThan(.7);
      expect(halfway).toBeLessThan(1.3);
      replay.step(.1);replay.step(.1);replay.step(.04);
      expect(draw()).toBeLessThan(.23);
      replay.step(.05);
    }
  }finally{rig.dispose();}
});
