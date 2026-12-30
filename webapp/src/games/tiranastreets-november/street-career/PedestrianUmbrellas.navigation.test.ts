// @vitest-environment node
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader,type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {afterEach,expect,it,vi} from 'vitest';
import {SharedHumans} from './SharedHumans';
import {humanoidBones} from './humanoidRig.mjs';
import {humanoidPalmPoint} from './humanoidHands.mjs';
import type {NPC} from '../shared/engine.mjs';
import type {StreetPrecipitation} from './PedestrianUmbrellas';

vi.mock('../livingVisuals',()=>({LivingVisuals:class{pose(){}forget(){}dispose(){}}}));
vi.mock('../HumanModelLoader',()=>({HumanModelLoader:class{dispose(){}}}));
vi.mock('./SharedGameCast',()=>({SHARED_GAME_CAST:[]}));
vi.mock('../../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('../../tirana-neighbourhood/raisedPaving',()=>({topAt:()=>0}));
vi.mock('../battle-royale/royaleHumanRoster.mjs',()=>({ROYALE_CATALOGUE:[],ROYALE_HUMANS:[],royaleAppearance:(actor:unknown)=>actor}));

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

async function street(){
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})});
  const asset={id:'tirana-citizen-2',url:'/assets/tirana-streets/population/citizen-2.glb',
    label:'Citizen 3',roles:['civilian'],sourceId:'test',licence:'test',height:1.76};
  const src=readFileSync(new URL('../../../../public'+asset.url,import.meta.url));
  const loader=new GLTFLoader().register(()=>({name:'NO_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const gltf=await loader.parseAsync(new Uint8Array(src).buffer,'');
  const layer=new SharedHumans([asset]);
  (layer as unknown as {sources:Map<string,GLTF>}).sources.set(asset.url,gltf);
  layer.group.position.set(22,1,-37);
  layer.group.rotation.y=.64;
  const crowd=Array.from({length:15},(_,i):NPC=>({
    id:'shop-walk-'+i,x:i*1.55,z:0,y:0,kind:'civilian',motion:'walk',anim:'walk',
    heading:Math.PI,speed:1.25,health:100,weapon:null,downUntil:0
  }));
  let clock=0;
  const update=(weather?:StreetPrecipitation,rows=crowd,battery=false,solo=true)=>{
    layer.update(rows,{x:0,z:2},clock+=1/60,1/60,battery,undefined,false,solo,false,'off',undefined,undefined,weather);
    return layer.group.getObjectByName('Career · rain umbrellas') as T.InstancedMesh|undefined;
  };
  return {layer,crowd,update};
}

it('keeps a single weather batch within the current visible cast and releases it on exit',async()=>{
  const {layer,crowd,update}=await street();
  expect(update()).toBeUndefined();
  expect(update({rain:1},crowd,false,false)).toBeUndefined();
  const batch=update({rain:1})!;
  expect(batch.count).toBe(12);
  const dispose=vi.fn();
  batch.geometry.addEventListener('dispose',dispose);
  expect(update({hail:1},crowd,true)).toBe(batch);
  expect(batch.count).toBe(5);
  expect(update({rain:1},crowd.slice(0,2).map(n=>({...n,x:0})))?.count).toBe(1);
  expect(update({rain:1},[
    {...crowd[0],motion:'drive'}, {...crowd[1],motion:'cycle'}, {...crowd[2],kind:'dealer'},
    {...crowd[3],anim:'hit'}, {...crowd[4],health:0}, {...crowd[5],anim:'fight'},
    {...crowd[6],role:'plainclothes'}, {...crowd[7],weapon:'pistol'}
  ])?.count).toBe(0);
  expect(update(undefined)?.visible).toBe(false);
  expect(update({rain:1},crowd,false,false)?.visible).toBe(false);
  layer.dispose();
  expect(dispose).toHaveBeenCalledOnce();
  expect(batch.parent).toBeNull();
},20000);

it('uses the moving civilian palm as the shaft origin and tilts the canopy under gusts',async()=>{
  const {layer,crowd,update}=await street();
  const n=crowd[0],rows=[n];
  const batch=update({rain:1},rows)!;
  const model=layer.group.getObjectByName('shared-npc:'+n.id)!;
  const bones=humanoidBones(model),m=new T.Matrix4();
  const directions=[];
  for (const windX of [-10,10]) {
    for(let i=0;i<9;i++){
      n.z+=.021;
      n.heading+=.026;
      update({rain:1,windX,gust:1},rows);
      batch.getMatrixAt(0,m);
      m.premultiply(layer.group.matrixWorld);
      const palm=humanoidPalmPoint(bones,'right');
      expect(new T.Vector3().setFromMatrixPosition(m).distanceTo(palm)).toBeCloseTo(Math.hypot(.025,.028),5);
      const crown=new T.Vector3(0,.948,0).applyMatrix4(m);
      const head=bones.get('head')!.getWorldPosition(new T.Vector3());
      expect(crown.y-head.y).toBeGreaterThan(.29);
      expect(Math.hypot(crown.x-head.x,crown.z-head.z)).toBeLessThan(.45);
    }
    directions.push(new T.Vector3(0,1,0).transformDirection(m).x);
  }
  expect(directions[0]-directions[1]).toBeGreaterThan(.07);
  layer.dispose();
},20000);
