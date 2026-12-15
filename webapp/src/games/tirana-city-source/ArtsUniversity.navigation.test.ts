// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {REFERENCE_BUILDINGS} from './profiles.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {artsUniversity} from './ArtsUniversity';

const id='410277122';
const host=WORLD.buildings.find(b=>b.id===id)!;

it('keeps the five openings across the split frontage and the upper stone wall clear',()=>{
  const before=JSON.stringify(host);
  const layer=new ReferenceFacades(WORLD,new Set([id]));
  try{
    const group=layer.group.children.find(g=>g.userData.osmWay===id)!;
    const meshes=group.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    const out=new T.Vector3(.979,0,-.204).normalize();
    const at=(u:number,y:number,d:number)=>new T.Vector3(129.97+u*out.z,y,1081.27-u*out.x).addScaledVector(out,d);
    const hit=(u:number,y:number)=>new T.Raycaster(at(u,y,5),out.clone().negate()).intersectObjects(meshes,false)[0];
    const color=(u:number,y:number)=>(hit(u,y).object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.color.getHex();
    for(const x of [-7.4,-3.7,0,3.7,7.4]){
      expect(color(x,2)).toBe(0x354349);
      expect(color(x,7.7)).toBe(REFERENCE_BUILDINGS[id].color);
      expect(hit(x,2).distance-hit(x+1.85,2).distance).toBeGreaterThan(.16);
    }
    for(const side of [-1,1])for(const y of [1.56,4.52,7.7]){
      let bays=0,inside=false;
      for(let u=10;u<31.5;u+=.25){
        // The dark meeting rail also belongs to the shutter pair.
        const sample=color(side*u,y);
        if(sample===0x244333&&!inside)bays++;
        inside=sample===0x244333||sample===0x354349;
      }
      expect(bays).toBe(5);
    }
    for(const [d,y] of [[1.7,.15],[1.3,.3],[.98,.45],[.45,.6]]){
      const ray=new T.Raycaster(at(0,2,d),new T.Vector3(0,-1,0));
      expect(ray.intersectObjects(meshes,false)[0].point.y).toBeCloseTo(y);
    }
    expect(meshes.length).toBeLessThanOrEqual(5);
    expect(meshes.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0)).toBeLessThan(4000);
    expect(JSON.stringify(host)).toBe(before);
  }finally{layer.dispose();}
});

it('fits either ring winding and declines disconnected or unrelated facades',()=>{
  const p=REFERENCE_BUILDINGS[id],edges=facadeEdges([...host.p].reverse());
  const add=(_:number,g:T.BufferGeometry)=>g.dispose();
  expect(artsUniversity(p,edges,host.h,add)).toBe(true);
  expect(artsUniversity(p,edges.filter(e=>e.z<1090),host.h,add)).toBe(false);
  expect(artsUniversity({...p,style:'other'},edges,host.h,add)).toBe(false);
});
