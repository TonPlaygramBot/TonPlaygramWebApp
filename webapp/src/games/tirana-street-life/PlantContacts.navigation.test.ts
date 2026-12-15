// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {CityCompletionLayer} from '../tirana-city-completion/CityCompletionLayer';
import {CITY_COMPLETION} from '../tirana-city-completion/data.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {ShopPavingLayer} from './ShopPavingLayer';
import {SHOP_PLANTERS} from './shopPavingData.mjs';

it('grounds shrubs and every trunk LOD without lifting a custom riverbank root',()=>{
 const tree={height:8,crown:4,shape:'column',seed:3,zone:'mapped',z:200};
 const trees=[{...tree,id:'tree',x:100},{...tree,id:'bank',x:109,baseOffset:-.264}];
 const shrubs=CITY_COMPLETION.shrubs.filter(p=>pointInUrbanBounds(p,1));
 const ctx=new Proxy({},{get:()=>()=>{}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
 const layer=new CityCompletionLayer({},{
  trees,shrubs,fixtures:[],parking:[],arrows:[],greenAreas:[],source:{}
 });
 try{
  const matrix=new T.Matrix4();
  for(const [lod,x] of [95,0,-350].entries()){
   layer.update(lod,{x,z:200});
   const mesh=layer.trees['batches'].find(b=>b.shape==='column'&&b.lod===lod)!.wood;
   expect(mesh.count).toBe(2);
   const p=mesh.geometry.getAttribute('position');
   const rim=Array.from({length:p.count},(_,i)=>p.getY(i)).filter(y=>y<.1);
   expect(rim.length).toBeGreaterThan(4);
   for(const y of rim)expect(y).toBeCloseTo(0,5);
   mesh.getMatrixAt(0,matrix);
   expect(matrix.elements[13]).toBeCloseTo(groundHeight(100,200),6);
   mesh.getMatrixAt(1,matrix);
   expect(matrix.elements[13]).toBeCloseTo(groundHeight(109,200)-.264,6);
  }
  const batch=layer['batches'].get('shrub')!;
  expect(batch.meshes).toHaveLength(1);
  const shrub=batch.meshes[0];
  const tint=shrub.geometry.getAttribute('color');
  expect(tint.normalized).toBe(true);
  const values=Array.from({length:tint.count},(_,i)=>tint.getY(i));
  expect(Math.min(...values)).toBeLessThan(.6);
  expect(Math.max(...values)).toBeCloseTo(1);
  shrub.geometry.computeBoundingBox();
  for(const [i,s] of [shrubs[0],shrubs.at(-1)!].entries()){
   layer.update(i+4,s,!!i);
   expect(shrub.count).toBeGreaterThan(0);
   shrub.getMatrixAt(0,matrix);
   const min=shrub.geometry.boundingBox!.min.y;
   expect(min*matrix.elements[5]+matrix.elements[13]).toBeCloseTo(groundHeight(s.x,s.z),5);
  }
 }finally{layer.dispose();vi.unstubAllGlobals();}
});

it('fits upright terracotta pots to the actual sloped landing triangles, including small clipped pads',()=>{
 const layer=new ShopPavingLayer();
 const pots=layer.mesh.children[0] as T.InstancedMesh;
 const ray=new T.Raycaster(),matrix=new T.Matrix4(),world=new T.Vector3();
 const foot=pots.geometry.getAttribute('position');
 const base=Array.from({length:foot.count},(_,i)=>i).filter(i=>foot.getY(i)===0);
 expect(base.length).toBeGreaterThanOrEqual(12);
 const seen=new Set<string>();
 try{
  // Refresh the reusable mesh under each pot and ray-test its actual bottom
  // ring. A stale bounding sphere would also skip intersections after travel.
  for(const [x,z] of SHOP_PLANTERS){
   layer.update({x,z},false);
   const g=layer.mesh.geometry;
   g.computeBoundingSphere();
   for(let i=0;i<pots.count;i++){
    pots.getMatrixAt(i,matrix);
    const key=matrix.elements[12]+','+matrix.elements[14];
    if(seen.has(key))continue;
    seen.add(key);
    let highest=-Infinity,lowest=Infinity;
    for(const j of base){
     world.fromBufferAttribute(foot,j).applyMatrix4(matrix);
     ray.ray.origin.set(world.x,1,world.z);
     ray.ray.direction.set(0,-1,0);
     const hit=ray.intersectObject(layer.mesh,false)[0];
     expect(hit).toBeDefined();
     const gap=world.y-hit.point.y;
     highest=Math.max(highest,gap);lowest=Math.min(lowest,gap);
    }
    expect(highest).toBeCloseTo(0,4);
    expect(lowest).toBeGreaterThan(-.011);
   }
  }
  expect(seen.size).toBe(SHOP_PLANTERS.length);
 }finally{layer.dispose();}
});
