// @vitest-environment node
import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {FacadeHardware} from './FacadeHardware';
import {bakedParts} from './bakedGeometry';
import {facadeModules} from './facadeCore.mjs';
import {streetOpenings} from './GroundBays';
import {rooflineLayout} from './rooflineLayout';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

const byId=(id:string)=>NEIGHBOURHOOD.buildings.find(b=>String(b.id)===id)!;
const door=(b:ReturnType<typeof byId>)=>facadeModules(b,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay');
const idMatrix=new T.Matrix4();

it('keeps the existing Marga Residence service units clear of the surrounds and flush to the wall',()=>{
  const b=byId('relation/14863068'),bays=facadeModules(b,{allowEstimatedHeight:true});
  let units=0;
  for(const [index,unit] of bays.entries()){
    if(unit.model!=='air_conditioner')continue;
    units++;
    const window=bays[index-1];
    expect(window.model).toBe('window_bay');
    expect(window.flat).toBeUndefined();
    const x=unit.x-window.x,z=unit.z-window.z;
    const normalX=Math.sin(unit.yaw),normalZ=Math.cos(unit.yaw);
    expect(Math.abs(x*normalZ-z*normalX)-.4).toBeGreaterThan(.88*window.scaleX!+.059);
    expect(x*normalX+z*normalZ+.065+.015).toBeCloseTo(0,6);
  }
  expect(units).toBeGreaterThan(0);
  const shop=Object.assign(()=>false,{upper:(_id:string|number,_x:number,_z:number,_nx:number,_nz:number,width:number)=>width===.8});
  expect(facadeModules(b,{allowEstimatedHeight:true,overlapsShop:shop}).some(p=>p.model==='air_conditioner')).toBe(false);
});

it('hides ground dressing against shared walls, retaining a higher cornice and all open faces',()=>{
  const block=byId('449516371'),front=streetOpenings(block,door(block));
  expect(front.length).toBeGreaterThan(0);
  const roof=byId('398662864'),trim=rooflineLayout(roof,door(roof));
  expect(trim.some(e=>e.pipe)).toBe(true);
  const shared=(b:typeof block,h:number)=>new WeakMap(facadeEdges(b.p).map(e=>[e.a,{p:b.p,h}] as const));
  expect(streetOpenings(block,door(block),undefined,undefined,shared(block,3))).toHaveLength(0);
  expect(rooflineLayout(roof,door(roof),undefined,shared(roof,roof.h))).toHaveLength(0);
  const higher=rooflineLayout(roof,door(roof),undefined,shared(roof,roof.h-.4));
  expect(higher).toHaveLength(trim.length);
  expect(higher.every(e=>!e.pipe&&!e.sills.length&&!e.shades.length)).toBe(true);
  expect(streetOpenings(block,door(block))).toEqual(front);
});

it('matches the original Blender pivots after streaming and switches back to the battery materials',async()=>{
  const bytes=await readFile('public/assets/tirana-streets/completion/city-completion-kit.glb');
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  scene.updateMatrixWorld(true);
  const layer=new FacadeHardware();
  const original=new T.MeshStandardMaterial();
  const objects:T.InstancedMesh[]=[];
  const extents=(g:T.BufferGeometry)=>{
    const attr=g.getAttribute('fittingPoint') as T.BufferAttribute;
    return new T.Box3().setFromBufferAttribute(attr).min.toArray().concat(new T.Box3().setFromBufferAttribute(attr).max.toArray());
  };
  for(const part of bakedParts('air_conditioner')){
    const node=scene.getObjectByName('air_conditioner__'+part.material) as T.Mesh;
    for(const [geometry,local] of [[part.geometry,idMatrix],[node.geometry,node.matrixWorld]] as const){
      const mesh=new T.InstancedMesh(geometry,original,2);
      objects.push(mesh);
      layer.bind(mesh,'air_conditioner',part.material,local);
    }
    if(part.material==='steel')continue;
    const baked=extents(part.geometry);
    extents(node.geometry).forEach((v,i)=>expect(v).toBeCloseTo(baked[i],5));
  }
  layer.update(false);
  expect(objects[0].material).toBe(objects[1].material);
  expect(objects[0].material).not.toBe(original);
  const released=vi.fn();
  (objects[0].material as T.Material).addEventListener('dispose',released);
  layer.update(true);
  expect(objects.every(mesh=>mesh.material===original)).toBe(true);
  layer.dispose();
  expect(released).toHaveBeenCalledOnce();
  for(const mesh of objects){mesh.geometry.dispose();mesh.dispose();}
  original.dispose();
});

it('projects the same frame profile before and after streaming, without touching the glazing',async()=>{
  const bytes=await readFile('public/assets/tirana-streets/completion/city-completion-kit.glb');
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  scene.updateMatrixWorld(true);
  const layer=new FacadeHardware(),original=new T.MeshStandardMaterial();
  const objects:T.InstancedMesh[]=[],frames:T.InstancedMesh[]=[];
  for(const model of ['window_bay','entrance_bay']){
    for(const part of bakedParts(model)){
      if(part.material!=='frame'&&part.material!=='glass'){part.geometry.dispose();continue;}
      const node=scene.getObjectByName(model+'__'+part.material) as T.Mesh;
      for(const [geometry,local] of [[part.geometry,idMatrix],[node.geometry,node.matrixWorld]] as const){
        const mesh=new T.InstancedMesh(geometry,original,2);
        objects.push(mesh);
        layer.bind(mesh,model,part.material,local);
        if(part.material==='frame')frames.push(mesh);
        else expect(geometry.hasAttribute('fittingPoint')).toBe(false);
      }
      if(part.material==='frame'){
        const box=(g:T.BufferGeometry)=>new T.Box3().setFromBufferAttribute(g.getAttribute('fittingPoint') as T.BufferAttribute);
        const a=box(part.geometry),b=box(node.geometry);
        expect(a.min.distanceTo(b.min)+a.max.distanceTo(b.max)).toBeLessThan(.00002);
      }
    }
  }
  layer.update(false);
  expect(frames).toHaveLength(4);
  const finish=frames[0].material as T.Material;
  expect(finish.name).toBe('Tirana:profiled-sash');
  for(const object of objects)expect(object.material).toBe(frames.includes(object)?finish:original);
  const release=vi.fn();
  finish.addEventListener('dispose',release);
  layer.update(true);
  expect(objects.every(mesh=>mesh.material===original)).toBe(true);
  layer.dispose();
  expect(release).toHaveBeenCalledOnce();
  for(const mesh of objects){mesh.geometry.dispose();mesh.dispose();}
  original.dispose();
});
