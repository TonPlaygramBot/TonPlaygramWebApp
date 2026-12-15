// @vitest-environment node
import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {humanoidBones} from '../street-career/humanoidRig.mjs';
import {selectedPlayerUrl} from '../playerCatalog.mjs';
import {loadTuri} from './turi';
import {createTuriGait} from './turiGait';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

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
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(function(this:GLTFLoader,bytes,path){
    this.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
    return parse.call(this,bytes,path);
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
