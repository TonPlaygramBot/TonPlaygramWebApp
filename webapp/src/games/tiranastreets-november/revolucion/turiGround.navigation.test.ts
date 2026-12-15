// @vitest-environment node
import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {humanoidBones} from '../street-career/humanoidRig.mjs';
import {selectedPlayerUrl} from '../playerCatalog.mjs';
import {loadTuri} from './turi';
import {createTuriStepClock} from './turiGait';
import {fixedClock} from './fixedClock.mjs';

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

it('counts each simulation step once across duplicate frames, pauses and a fresh march',()=>{
  const clock=createTuriStepClock(), frame=1/120;
  expect(clock(frame,0,true)).toBe(frame); // briefing portrait
  expect(clock(frame,0)).toBe(0);
  expect(clock(frame,1/60)).toBeCloseTo(1/60);
  expect(clock(frame,1/60)).toBe(0);
  expect(clock(.04,4/60)).toBeCloseTo(3/60);
  expect(clock(0,4/60)).toBe(0);
  expect(clock(frame,0)).toBe(frame);
  expect(clock(frame,10)).toBe(frame);
  expect(clock(frame,10)).toBe(0);
});

it('limits planted toe drift in both directions and holds the pose between simulation ticks',async()=>{
  loadLocalAssets();
  const actor=await loadTuri();
  const street=new T.Group();
  street.rotation.y=.73;
  street.position.set(205,0,-60);
  street.add(actor.group);
  const bones=humanoidBones(actor.group);
  const point=(joint:string)=>bones.get(joint)!.getWorldPosition(new T.Vector3());
  const feet=['lefttoebase','righttoebase'];
  const simulate=fixedClock(), clock=createTuriStepClock();
  let elapsed=0;
  try{
    for(const fps of [60,120])for(const speed of [1.5,-1.5,4.2,-4.2,7.6,-7.6,0]){
      const previous=feet.map(point);
      let samples=0, drift=0, duplicate=0, lane=1;
      for(let i=0;i<fps*2;i++){
        const ticks=simulate(1/fps,(dt:number)=>{
          elapsed+=dt;
          actor.group.position.x+=speed*dt;
        });
        actor.animate(clock(1/fps,elapsed),Math.abs(speed)/7.6,false);
        const left=actor.group.worldToLocal(point('leftfoot'));
        const right=actor.group.worldToLocal(point('rightfoot'));
        lane=Math.min(lane,right.x-left.x);
        for(const [j,key] of feet.entries()){
          const toe=point(key), before=previous[j];
          if(!ticks)duplicate=Math.max(duplicate,toe.distanceTo(before));
          // Measure unsigned travel on the actual ground plane so sliding
          // first one way and then the other cannot cancel out.
          if(i>fps*.55 && toe.y<.069 && before.y<.069){
            drift+=fps*Math.hypot(toe.x-before.x,toe.z-before.z);
            samples++;
          }
          previous[j]=toe;
        }
      }
      const label=`${speed} m/s at ${fps} Hz`;
      expect(samples,label).toBeGreaterThan(20);
      expect(duplicate,label).toBeLessThan(1e-5);
      expect(lane,label).toBeGreaterThan(.09);
      // A sprint reaches the limits of the lateral stride before toe-off.
      const pace=Math.abs(speed);
      expect(drift/samples,label).toBeLessThan(pace>5 ? 3.4 : pace>2 ? .65 : .26);
    }
  }finally{actor.dispose();}
},30_000);
