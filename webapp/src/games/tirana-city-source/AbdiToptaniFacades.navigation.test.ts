// @vitest-environment jsdom
import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {facadeEdges,type FacadeEdge} from './sourceCore.mjs';

const mall='177186612',plaza='469424840';
const ids=new Set([mall,plaza]);
const geometry=(mesh:T.Object3D)=>(mesh as T.Mesh).geometry;
function sample(group:T.Object3D,e:FacadeEdge,u:number,y:number){
 const eye=new T.Vector3(e.a[0]+u*e.ux+3*e.nx,y,e.a[1]+u*e.uz+3*e.nz);
 const ray=new T.Raycaster(eye,new T.Vector3(-e.nx,0,-e.nz),0,3.1);
 const hit=ray.intersectObject(group,true)[0];
 const material=(hit.object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material;
 return {color:material.color.getHex(),depth:3-hit.distance};
}

it('limits Abdi Toptani glazing to the retained mall and hotel frontages without adding batches',()=>{
 const buildings=WORLD.buildings.filter(b=>ids.has(b.id));
 const snapshot=JSON.stringify(buildings);
 const baseline=new ReferenceFacades(WORLD,ids);
 const other=new ReferenceFacades(WORLD,ids,{abdiToptani:true});
 const career=new ReferenceFacades(WORLD,ids,{careerDetail:true,abdiToptani:true});
 try{
  for(const layer of [baseline,other,career])layer.group.updateMatrixWorld(true);
  expect(buildings).toHaveLength(2);
  for(const b of buildings){
   const edges=facadeEdges(b.p);
   const group=(layer:ReferenceFacades)=>layer.group.children.find(g=>g.userData.osmWay===b.id)!;
   const old=group(baseline),unchanged=group(other),active=group(career);
   expect(active.children).toHaveLength(old.children.length);
   const vertices=(g:T.Object3D)=>g.children.reduce((n,m)=>n+geometry(m).attributes.position.count,0);
   expect(vertices(active)).toBeLessThan(vertices(old));
   expect(vertices(unchanged)).toBe(vertices(old));
   if(b.id===mall){
    for(const i of [20,25]){
     const e=edges[i],at=(x:number)=>i===20?x:e.length-x;
     // Mapped corners have paired pulls and recessed glazing. The
     // cladding steps back a bay over the first band of glass.
     for(const sign of [-1,1]){
      expect(sample(active,e,at(2.52+sign*.16),1.27).depth).toBeCloseTo(.3,3);
      expect(sample(active,e,at(2.52+sign*.7),.65).color).toBe(0x365867);
     }
     // Added dark fascia and sill joints remain within the existing bay.
     const fascia=sample(active,e,at(2.52),3.07);
     expect(fascia.color).toBe(0x365867);
     expect(fascia.depth).toBeCloseTo(.4425,3);
     const sill=sample(active,e,at(2.52),.16);
     expect(sill.color).toBe(0x365867);
     expect(sill.depth).toBeCloseTo(.2535,3);
     expect(sample(active,e,at(5.42),3.7).depth).toBeCloseTo(.55,3);
     expect(sample(active,e,at(5.42),7.7).depth).toBeCloseTo(.12,3);
    }
    for(const e of edges.slice(21,25)){
     expect(sample(active,e,e.length*.37,1.45).color).toBe(0x365867);
    }
    expect(sample(active,edges[0],2,1)).toEqual(sample(old,edges[0],2,1));
   }else{
    const e=edges[2],u=e.length/2+.39;
    expect(sample(old,e,u,.58).color).not.toBe(0x365867);
    expect(sample(active,e,u,.58).color).toBe(0x365867);
    expect(sample(active,e,u,5)).toEqual(sample(old,e,u,5));
   }
  }
  expect(JSON.stringify(buildings)).toBe(snapshot);
 }finally{career.dispose();other.dispose();baseline.dispose();}
},30000);
