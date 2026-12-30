// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {afterAll,beforeAll,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader,type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {NPC} from '../shared/engine.mjs';
import {SharedHumans} from './SharedHumans';

vi.mock('../livingVisuals',()=>({LivingVisuals:class{pose(){}forget(){}dispose(){}}}));
vi.mock('../HumanModelLoader',()=>({HumanModelLoader:class{dispose(){}}}));
vi.mock('./SharedGameCast',()=>({SHARED_GAME_CAST:[]}));
vi.mock('../../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('../../tirana-neighbourhood/raisedPaving',()=>({topAt:()=>0}));
vi.mock('../battle-royale/royaleHumanRoster.mjs',()=>({ROYALE_CATALOGUE:[],ROYALE_HUMANS:[],royaleAppearance:(npc:NPC)=>npc}));

beforeAll(()=>{
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  vi.stubGlobal('ProgressEvent',class{});
});
afterAll(()=>vi.unstubAllGlobals());

function skins(root:T.Object3D){
  const meshes:T.SkinnedMesh[]=[];
  root.traverse(o=>{if(o instanceof T.SkinnedMesh)meshes.push(o);});
  return meshes;
}

async function fixture(index:number){
  const url='/assets/tirana-streets/population/citizen-'+index+'.glb';
  const bytes=await readFile(new URL('../../../../public'+url,import.meta.url));
  const source:GLTF=await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const asset={id:'tirana-citizen-'+index,label:'Citizen',url,roles:['civilian'],sourceId:'test',licence:'test'};
  const mount=()=>{
    const people=new SharedHumans([asset]);
    people['requested'].add(url);
    people['sources'].set(url,source);
    people['signs'].set('CITIZEN',new T.SpriteMaterial());
    return people;
  };
  return {mount,source};
}

it.each([0,1,2,3,4,5,6,7])('keeps a private skin palette per Career pedestrian for citizen-%i',async index=>{
  const {mount,source}=await fixture(index);
  const career=mount(),reference=mount();
  const walker={id:'walker',kind:'civilian',x:0,z:5,motion:'walk',behavior:'walk',
    anim:'walk',speed:1.2,heading:Math.PI,health:100,weapon:null,downUntil:0} as NPC;
  const other={...walker,id:'other',x:3,heading:0};
  const frame=(i:number)=>{
    walker.z+=walker.speed/90;
    for(const layer of [career,reference]){
      layer.update([walker,other],{x:0,z:0},i/90,1/90,false,undefined,false,layer===career);
      layer.group.updateMatrixWorld(true);
    }
  };
  try{
    frame(0);
    const meshes=(layer:SharedHumans,id:string)=>skins(layer['actors'].get(id)!.model);
    const actual=meshes(career,walker.id),original=meshes(reference,walker.id);
    const palette=actual[0].skeleton;
    expect(actual.length).toBeGreaterThan(1);
    expect(new Set(actual.map(m=>m.skeleton)).size).toBe(1);
    expect(new Set(original.map(m=>m.skeleton)).size).toBe(original.length);
    const peer=meshes(career,other.id)[0].skeleton;
    expect(palette).not.toBe(peer);
    expect(palette.bones[0]).not.toBe(peer.bones[0]);
    expect(palette.bones[0]).not.toBe(skins(source.scene)[0].skeleton.bones[0]);
    const v=new T.Vector3(),w=new T.Vector3();
    let maxError=0;
    for(let f=1;f<=24;f++){
      frame(f);
      if(f%8!==0)continue;
      palette.update();
      for(const [i,m] of actual.entries()){
        const base=original[i];
        base.skeleton.update();
        expect(palette.boneMatrices).toEqual(base.skeleton.boneMatrices);
        expect(m.geometry).toBe(base.geometry);
        expect(m.material).toBe(base.material);
        for(let j=0;j<m.geometry.attributes.position.count;j++){
          m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);
          base.getVertexPosition(j,w).applyMatrix4(base.matrixWorld);
          maxError=Math.max(maxError,v.distanceTo(w));
        }
      }
    }
    expect(maxError).toBe(0);
    palette.computeBoneTexture();
    peer.computeBoneTexture();
    const released=vi.fn();
    palette.boneTexture!.addEventListener('dispose',released);
    career.update([other],{x:0,z:0},1,1/90);
    expect(released).toHaveBeenCalledTimes(1);
    expect(peer.boneTexture).not.toBeNull();
  }finally{
    career.dispose();
    reference.dispose();
  }
},30000);

it('skips empty hand props in Career but clears a previous item and keeps spray gestures',async()=>{
  const {mount}=await fixture(0);
  const people=mount();
  const pose=vi.spyOn(people['held'],'pose'),forget=vi.spyOn(people['held'],'forget');
  const n:NPC={id:'near',kind:'civilian',x:2,z:1,motion:'idle',heading:0,speed:0,health:100,weapon:null,downUntil:0};
  let time=0;
  const step=(solo=true)=>people.update([n],{x:0,z:0},time+=1/90,1/90,false,undefined,false,solo);
  try{
    step();step();
    expect(pose).not.toHaveBeenCalled();
    n.anim='spray';step();
    expect(pose).toHaveBeenCalledTimes(1);
    n.anim='idle';step();step();
    expect(forget).toHaveBeenCalledExactlyOnceWith('shared-near');
    n.weapon='egg';step();
    expect(pose).toHaveBeenCalledTimes(2);
    n.weapon=null;step();
    expect(forget).toHaveBeenCalledTimes(2);
    step(false);
    expect(pose).toHaveBeenCalledTimes(3);
    people.update([],{x:0,z:0},time,1/90);
    expect(forget).toHaveBeenCalledTimes(3);
  }finally{people.dispose();}
});
