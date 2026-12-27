// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {alignWalkRelief,alignWalkReliefSteps,publishWalkReliefMesh} from './walkReliefSampling';
import {CellWorkQueue} from './cellWorkQueue.mjs';
import {appendStreetStrip} from './streetSampling';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';

// Anonymous synthetic ridge, matching the actual shader's triangular lattice.
vi.mock('../tirana-east/cityTerrain.mjs',()=>({CITY_GRID:{x:0,z:0,step:15,nx:10,nz:10},cityAltitude:(x:number,z:number)=>.08*Math.max(0,x+z-15)}));
const vertices=[[1,1],[1,14],[14,14],[14,1]];
function make(level:number,indexed:boolean){
 const source=new T.BufferGeometry();
 source.setAttribute('position',new T.Float32BufferAttribute(vertices.flatMap(([x,z])=>[x,level,z]),3));
 source.setAttribute('uv',new T.Float32BufferAttribute(vertices.flatMap(([x,z])=>[x/3,z/3]),2));
 source.setAttribute('corridorMaterial',new T.Uint8BufferAttribute([20,1,20,10,20,20,20,30],2));
 source.setIndex([0,1,2,0,2,3]);source.computeVertexNormals();
 return indexed?source:source.toNonIndexed();
}
function survey(g:T.BufferGeometry,level:number){
 const p=g.getAttribute('position'),index=g.index,count=index?.count??p.count,uv=g.getAttribute('uv'),style=g.getAttribute('corridorMaterial');let area=0,maxError=0;
 for(let i=0;i<count;i+=3){const q=[0,1,2].map(j=>index?index.getX(i+j):i+j).map(v=>[p.getX(v),p.getY(v),p.getZ(v)]);area+=Math.abs((q[1][0]-q[0][0])*(q[2][2]-q[0][2])-(q[1][2]-q[0][2])*(q[2][0]-q[0][0]))/2;
  for(let a=1;a<=6;a++)for(let b=1;a+b<=7;b++){const w=[a/8,b/8,1-(a+b)/8],x=q.reduce((s,v,j)=>s+v[0]*w[j],0),z=q.reduce((s,v,j)=>s+v[2]*w[j],0),h=q.reduce((s,v,j)=>s+(v[1]+cityAltitude(v[0],v[2]))*w[j],0);maxError=Math.max(maxError,Math.abs(h-cityAltitude(x,z)-level));}}
 for(let i=0;i<p.count;i++){expect(p.getY(i)).toBeCloseTo(level,6);expect(uv.getX(i)).toBeCloseTo(p.getX(i)/3,5);expect(uv.getY(i)).toBeCloseTo(p.getZ(i)/3,5);expect(style.getX(i)).toBe(20);expect(p.getX(i)).toBeGreaterThanOrEqual(1);expect(p.getX(i)).toBeLessThanOrEqual(14);expect(p.getZ(i)).toBeGreaterThanOrEqual(1);expect(p.getZ(i)).toBeLessThanOrEqual(14);}
 return {area,maxError};
}
it('keeps both existing walk heights, coverage and attributes continuous across a relief ridge',()=>{
 for(const indexed of [true,false])for(const level of [.071,.075]){const g=make(level,indexed);const before=survey(g,level);expect(before.maxError).toBeGreaterThan(.02);alignWalkRelief(g,level);const after=survey(g,level);expect(after.area).toBeCloseTo(before.area,6);expect(after.maxError).toBeLessThan(.0015);expect(!!g.index).toBe(indexed);g.dispose();}
});
it('does not modify a raised or other non-eligible surface',()=>{const g=make(.23,true),p=g.getAttribute('position'),i=g.index;alignWalkRelief(g,.071);expect(g.getAttribute('position')).toBe(p);expect(g.index).toBe(i);g.dispose();});

it('coarser pre-sampling preserves the same ordinary footway outline and local height before exact clipping',()=>{
 const ring=[[1,1],[46,1],[46,3],[1,3]],make=(edge?:number)=>{const out={positions:[] as number[],styles:[] as number[],indices:[] as number[]};appendStreetStrip(out,ring,2,.071,20,undefined,edge);return out;};
 const standard=make(),coarse=make(30);expect(coarse.indices.length).toBeLessThan(standard.indices.length);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(coarse.positions,3));g.setIndex(coarse.indices);alignWalkRelief(g,.071);
 const pos=g.getAttribute('position'),ix=g.index!;let area=0;for(let i=0;i<ix.count;i+=3){const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);area+=Math.abs((pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a))-(pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a)))/2;}
 expect(area).toBeCloseTo(90,5);for(let i=0;i<pos.count;i++)expect(pos.getY(i)).toBeCloseTo(.071,6);g.dispose();
});

function repeated(){const g=make(.071,true);const base=Array.from(g.index!.array);g.setIndex(Array.from({length:48},()=>base).flat());return g;}

it('resumable refinement stages attributes and preserves byte-identical direct output',()=>{
 const source=repeated(),direct=source.clone(),sliced=source.clone();
 alignWalkRelief(direct,.071);
 const original=sliced.getAttribute('position'),work=alignWalkReliefSteps(sliced,.071);
 let result=work.next(),slices=0;
 while(!result.done){slices++;expect(sliced.getAttribute('position')).toBe(original);result=work.next();}
 expect(slices).toBeGreaterThan(15);
 for(const [name,attr] of Object.entries(direct.attributes))expect(Array.from(sliced.getAttribute(name).array)).toEqual(Array.from(attr.array));
 expect(Array.from(sliced.index!.array)).toEqual(Array.from(direct.index!.array));
 expect(sliced.boundingBox).toEqual(direct.boundingBox);expect(sliced.boundingSphere).toEqual(direct.boundingSphere);
 source.dispose();direct.dispose();sliced.dispose();
});

it('real queue cancellation releases unpublished walk mesh exactly once, and completion attaches exactly once',()=>{
 const queue=new CellWorkQueue(),root=new T.Group(),mat=new T.MeshBasicMaterial();
 const cancelled=repeated(),cancelledMesh=new T.Mesh(cancelled,mat);
 const position=cancelled.getAttribute('position'),indices=cancelled.index;
 let disposed=0;cancelled.addEventListener('dispose',()=>disposed++);
 queue.sync([{key:'cancel',create:()=>publishWalkReliefMesh(root,cancelledMesh,.071)}]);
 queue.run(Infinity,1,()=>0);
 expect(root.children).toHaveLength(0);expect(queue.length).toBe(1);
 queue.sync([]);
 expect(root.children).toHaveLength(0);expect(disposed).toBe(1);
 expect(cancelled.getAttribute('position')).toBe(position);expect(cancelled.index).toBe(indices);
 queue.dispose();expect(disposed).toBe(1);
 const complete=repeated(),mesh=new T.Mesh(complete,mat);
 queue.sync([{key:'complete',create:()=>publishWalkReliefMesh(root,mesh,.071)}]);
 queue.run(Infinity,1,()=>0);expect(root.children).toHaveLength(0);
 queue.run(Infinity,10000,()=>0);
 expect(queue.length).toBe(0);expect(root.children).toEqual([mesh]);
 queue.run(Infinity,10000,()=>0);expect(root.children).toEqual([mesh]);
 queue.dispose();complete.dispose();mat.dispose();
});

it('conforms the low through-paths in a mixed walk batch without moving a raised bridge',()=>{
 const g=make(.004,true);
 const p=g.getAttribute('position');
 const batch=new T.BufferGeometry();
 const levels=[.004,.071,.16];
 batch.setAttribute('position',new T.Float32BufferAttribute(
   levels.flatMap(y=>vertices.flatMap(([x,z])=>[x,y,z])),3));
 batch.setIndex(levels.flatMap((_,i)=>[0,1,2,0,2,3].map(v=>v+i*p.count)));
 const steps=alignWalkReliefSteps(batch,.071,.004);
 while(!steps.next().done){}
 const q=batch.getAttribute('position'),idx=batch.index!;
 let raised=0;
 const cuts=new Set<number>();
 for(let i=0;i<idx.count;i++){
   const v=idx.getX(i),mm=Math.round(q.getY(v)*1000);
   if(mm===160){raised++;continue;}
   if(q.getX(v)+q.getZ(v)===15&&q.getX(v)===7.5)cuts.add(mm);
 }
 expect(raised).toBe(6);
 expect(cuts).toEqual(new Set([4,71]));
 batch.dispose();g.dispose();
});
