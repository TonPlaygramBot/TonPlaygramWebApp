// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {afterAll,beforeAll,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader,type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {SharedHumans} from './SharedHumans';
import {NEUTRAL_DETAIL_PROFILES} from './neutralDetailRoster.mjs';
import {stableActorHash} from './humanRoster.mjs';
import type {NPC} from '../shared/engine.mjs';

vi.mock('../livingVisuals',()=>({LivingVisuals:class{pose(){}forget(){}dispose(){}}}));
vi.mock('../HumanModelLoader',()=>({HumanModelLoader:class{dispose(){}}}));
vi.mock('./SharedGameCast',()=>({SHARED_GAME_CAST:[]}));
vi.mock('../../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('../../tirana-neighbourhood/raisedPaving',()=>({topAt:()=>0}));
vi.mock('../battle-royale/royaleHumanRoster.mjs',()=>({ROYALE_CATALOGUE:[],ROYALE_HUMANS:[],royaleAppearance:(npc:unknown)=>npc}));

const profile=NEUTRAL_DETAIL_PROFILES[0];
let gltf:GLTF;
beforeAll(async()=>{
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  vi.stubGlobal('ProgressEvent',class{});
  const bytes=await readFile(new URL('../../../../public'+profile.asset.url,import.meta.url));
  gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
},60000);
afterAll(()=>vi.unstubAllGlobals());

function pedestrian(distance=72){
  const cast=Array.from({length:8},(_,i)=>({id:'tirana-citizen-'+i,label:'Street '+i,
    url:'/assets/tirana-streets/population/citizen-'+i+'.glb',roles:['civilian'],sourceId:'test',licence:'test',height:1.76}));
  const people=new SharedHumans(cast);
  const n={id:'pedestrian:42',x:0,z:distance,kind:'civilian',motion:'walk',anim:'walk',behavior:'walk',
    heading:Math.PI,speed:1.2,health:100,weapon:null,downUntil:0} as NPC;
  const asset=cast[stableActorHash(n.id)%8];
  // Preload an actual detailed civilian via the production mounting path.
  people['started']=true;
  people['requested'].add(asset.url);
  people['sources'].set(asset.url,gltf);
  people['signs'].set(asset.label.toUpperCase(),new T.SpriteMaterial());
  const actor=people['create'](n,{...asset,url:profile.asset.url},gltf);
  expect(actor.neutralDetail).toBeDefined();
  const pose=vi.spyOn(actor.animation,'update');
  const camera=new T.PerspectiveCamera(65,390/844,.01,350);
  camera.position.set(0,1.65,0);
  const paving={raisedPavingAt:()=>undefined};
  let time=0;
  const step=(hz:number,career=true,rain=0)=>{
    const dt=1/hz;time+=dt;n.z+=n.speed*dt;
    people.update([n],viewer,time,dt,false,camera,false,true,false,'off',
      career?paving:undefined,undefined,career?{rain}:undefined);
  };
  const viewer={x:0,z:0};
  const phase=()=> (actor.animation as unknown as {walkPhase:number}).walkPhase;
  return {actor,n,people,camera,step,pose,phase,viewer};
}


it.each([30,60,90,120])('retains the same walk phase and root on camera return at %i Hz',hz=>{
  const run=pedestrian(),reference=pedestrian();
  const frame=()=>{
    run.step(hz);
    // No Career host. Keep the original full cadence for comparison.
    reference.step(hz,false);
  };
  try{
    for(let i=0;i<hz*2;i++)frame();
    run.pose.mockClear();reference.pose.mockClear();
    for(let i=0;i<hz;i++)frame();
    expect(run.pose).toHaveBeenCalledTimes(10);
    expect(reference.pose).toHaveBeenCalledTimes(hz);
    expect(run.actor.root.visible).toBe(true);
    expect(run.actor.asset).toBe('tirana-citizen-'+(stableActorHash(run.n.id)%8));
    expect(run.people.loadedCount).toBe(1);
    expect(run.actor.root.position.distanceTo(reference.actor.root.position)).toBeLessThan(.00001);
    // Reveal in the middle of a skipped interval.
    for(let i=0;i<hz/20;i++)frame();
    run.pose.mockClear();
    run.camera.rotation.y=reference.camera.rotation.y=Math.PI;
    frame();
    expect(run.pose).toHaveBeenCalledTimes(1);
    expect(run.phase()).toBeCloseTo(reference.phase(),4);
    expect(run.actor.root.position.distanceTo(reference.actor.root.position)).toBeLessThan(.00001);
    for(const side of ['leftfoot','rightfoot']){
      const foot=(p:typeof run)=>p.actor.animation.rigs[0].bones.get(side)!.getWorldPosition(new T.Vector3());
      expect(foot(run).distanceTo(foot(reference))).toBeLessThan(.04);
    }
    for(let i=0;i<10;i++)frame();
    expect(run.pose).toHaveBeenCalledTimes(11);
    expect(run.phase()).toBeCloseTo(reference.phase(),4);
    for(const side of ['leftfoot','rightfoot']){
      const foot=(p:typeof run)=>p.actor.animation.rigs[0].bones.get(side)!.getWorldPosition(new T.Vector3());
      expect(foot(run).distanceTo(foot(reference))).toBeLessThan(.02);
    }
  }finally{run.people.dispose();reference.people.dispose();}
},90000);

it('keeps shadows, reactions and active rain gear at the original cadence',()=>{
  const run=pedestrian();
  const {people,n,viewer,camera,pose}=run;
  const carry=vi.spyOn(people['umbrellas'],'carry');
  const second=()=>{
    pose.mockClear();
    for(let i=0;i<60;i++)run.step(60,true,1);
  };
  try{
    second();
    n.behavior='yield';
    second();
    expect(pose).toHaveBeenCalledTimes(60);
    n.behavior='walk';
    n.motion='play';
    second();
    expect(pose).toHaveBeenCalledTimes(60);
    n.motion='walk';
    viewer.z=n.z-43;
    second();
    expect(pose).toHaveBeenCalledTimes(60);
    expect(run.actor.shadow).toBe(true);
    camera.position.z=viewer.z=n.z-12;
    camera.rotation.y=Math.PI;
    second();
    expect(pose).toHaveBeenCalledTimes(60);
    expect(carry).toHaveBeenCalledTimes(60);
    expect(people['umbrellas']['mesh']?.count).toBe(1);
  }finally{run.people.dispose();}
},90000);
