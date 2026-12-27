// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {STREET_LIFE} from './registry.mjs';
import {StreetLifeLayer} from './StreetLifeLayer';
import {buildStreetModel} from './streetModels.mjs';
import {stopMount} from './stopMount';

function walk(x:number,z:number,y:number,slope=0){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([
  x-8,y-8*slope,z-8, x+8,y+8*slope,z-8, x,y,z+8
 ],3));
 g.setAttribute('corridorMaterial',new T.Uint8BufferAttribute([32,32,32],1));
 return g;
}

it('seats each exposed bus stop pole and bench leg independently on a ramp without moving the joints',()=>{
 const sites=STREET_LIFE.stops.filter(p=>!p.shelter);
 expect(sites.some(s=>s.bench)).toBe(true);
 for(const site of sites){
  const model=buildStreetModel(site,'stop');
  const posts=model.parts.filter(p=>p.shape==='cylinder');
  const tops=posts.map(p=>p.p[1]+p.s[1]/2);
  const g=walk(site.x,site.z,.19,.035);
  const mount=stopMount(model,{raisedPavingAt:()=>g})!;
  for(let i=0;i<3;i++){
   const y=mount(.12);
   for(const [index,p] of posts.entries()){
    const dx=p.p[0]*Math.cos(site.yaw)+p.p[2]*Math.sin(site.yaw);
    expect(y+p.p[1]-p.s[1]/2).toBeCloseTo(.19+.035*dx,5);
    expect(p.p[1]+p.s[1]/2).toBeCloseTo(tops[index],6);
   }
  }
  g.dispose();
 }
});

it('moves the shelter deck, route signs and passengers together when paving streams in and out',()=>{
 const site=STREET_LIFE.stops.find(s=>s.shelter&&s.bench)!;
 const ground=groundHeight(site.x,site.z);
 const g=walk(site.x,site.z,ground+.15);
 const upper=walk(site.x,site.z,ground+2);
 let pavement:T.BufferGeometry|undefined;
 const ctx=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:90}):()=>{}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
 const layer=new StreetLifeLayer({stops:[site],storefronts:[],fuel:[],advertising:[]},
  {paving:{raisedPavingAt:()=>pavement}});
 const deck=layer['meshes'].get('box')!, signs=layer['labels'];
 const m=new T.Matrix4();
 const snapshot=()=>{
  const ys=[layer.seats[0].y];
  for(const mesh of [deck,signs]){
   expect(mesh.count).toBeGreaterThan(0);
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);
    ys.push(m.elements[13]);
   }
  }
  return ys;
 };
 try{
  layer.update(0,site,true);
  const before=snapshot();
  for(const [index,batch] of [g,upper,g,undefined].entries()){
   pavement=batch;
   layer.update(index+1,site,!!(index%2));
   const after=snapshot();
   expect(after).toHaveLength(before.length);
   for(const [i,y] of before.entries())expect(after[i]-y).toBeCloseTo(batch===g?-.08:0,5);
  }
 }finally{
  layer.dispose();g.dispose();upper.dispose();vi.unstubAllGlobals();
 }
});
