import {expect,it} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {appendBuildingShell,shellGeometry,type ShellBatch} from './buildingShell';
import {kaimiBlueFacade,kaimiBlueBand} from './kaimiFacadeBand.mjs';
import {SOURCE_REVIEWED_PAINT} from './facadePhotomaterials';
import {windowRows} from './buildingAppearance';
import {wallWindowProjection,windowVertex} from './wallWindows.mjs';
import {cityFacadeCharacter} from './districtFacadeCharacter.mjs';
import {facadeFinish} from './upperFacade';
import {MappedBuildingCells} from './MappedBuildingCells';

const raw=NEIGHBOURHOOD.buildings.find(b=>b.id==='1317373408')!;
const selected=reviewedBuildingHeight(raw,NEIGHBOURHOOD.buildings);
const held={...selected,visualHeightSource:'not the reviewed photograph'};
const edges=[0,1,6];
const assemble=(building:any,batchMode:boolean,enabled:boolean,partyWalls?:WeakMap<number[],any>,photo=true)=>{
 const positions:number[]=[],colors:number[]=[],facades=photo?[] as number[]:undefined,windows=photo?[] as number[]:undefined;
 const batch:ShellBatch|undefined=batchMode?{indices:[],normals:[],uv:[]}:undefined;
 appendBuildingShell(building,positions,colors,facades,windows,partyWalls,batch,0,enabled);
 return shellGeometry(positions,colors,facades,windows,batch);
};
const getTris=(g:T.BufferGeometry)=>g.index?.count?g.index.count/3:g.attributes.position.count/3;
const expanded=(g:T.BufferGeometry)=>g.index?g.toNonIndexed():g.clone();
const area=(g:T.BufferGeometry)=>{
 const p=g.attributes.position,n=g.index?.array??Array.from({length:p.count},(_,i)=>i);
 let sum=0;for(let i=0;i<n.length;i+=3){const a=new T.Vector3().fromBufferAttribute(p,n[i]),b=new T.Vector3().fromBufferAttribute(p,n[i+1]),c=new T.Vector3().fromBufferAttribute(p,n[i+2]);sum+=b.sub(a).cross(c.sub(a)).length()/2;}
 return sum;
};
const matchEdge=(p:T.BufferAttribute,i:number)=>{
 const a=new T.Vector2(p.getX(i),p.getZ(i)),b=new T.Vector2(p.getX(i+1),p.getZ(i+1)),c=new T.Vector2(p.getX(i+2),p.getZ(i+2));
 if(Math.max(Math.abs(p.getY(i)-p.getY(i+1)),Math.abs(p.getY(i)-p.getY(i+2)))<.0001)return -1;
 return selected.p.findIndex((v:number[],j:number)=>{
  const u=selected.p[(j+1)%selected.p.length],q=new T.Vector2(...v as [number,number]),r=new T.Vector2(...u as [number,number]);
  return [a,b,c].every(w=>w.distanceTo(q)<.001||w.distanceTo(r)<.001);
 });
};
const rows=windowRows(selected),character=cityFacadeCharacter(selected),finish=facadeFinish(selected,character,rows[0]);

it('guards exact Kaimi review and limits paint to three observed edges',()=>{
 expect(kaimiBlueFacade(selected)).toBe(true);
 expect(kaimiBlueFacade(raw)).toBe(false);
 expect(kaimiBlueFacade(held)).toBe(false);
 for(let i=0;i<selected.p.length;i++)expect(Boolean(kaimiBlueBand(true,i))).toBe(edges.includes(i));
 for(const candidate of [
  {...selected,h:22.5},{...selected,visualLevels:6},{...selected,originalHeight:4},
  {...selected,reviewedWall:0x123456},{...selected,reviewedElevation:1},{...selected,part:true},
  {...selected,roofHeight:1},{...selected,minHeight:.5},{...selected,holes:[[[1,2],[2,3],[3,4]]]},
  {...selected,tags:{...selected.tags,'facade:colour':'#333333'}},
  {...selected,tags:{...selected.tags,'building:levels':'7'}},
  {...selected,p:selected.p.map((p:number[],i:number)=>i===0?[p[0]+.02,p[1]]:p)},
 ])expect(kaimiBlueFacade(candidate)).toBe(false);
});

for(const indexed of [true,false])for(const reviewed of [true,false])
it(`exact coplanar color seam with retained pane packing (${indexed?'indexed':'direct'}, reviewed=${reviewed})`,()=>{
 const before=assemble(held,indexed,reviewed),after=assemble(selected,indexed,reviewed),b=expanded(before),a=expanded(after);
 try{
  expect(getTris(after)-getTris(before)).toBe(6);
  expect(area(after)).toBeCloseTo(area(before),4);
  const p=a.attributes.position as T.BufferAttribute,old=b.attributes.position as T.BufferAttribute;
  const unchanged=(g:T.BufferGeometry)=>{const p=g.attributes.position as T.BufferAttribute;const o:number[][]=[];for(let i=0;i<p.count;i+=3){const edge=matchEdge(p,i);if(edges.includes(edge))continue;
   const x=[] as number[];for(let k=i;k<i+3;k++)for(const [attr,len] of [['position',3],['normal',3],['uv',2],['color',3],['cityFacadeClass',1],['cityWindow',4]] as const)for(let j=0;j<len;j++)x.push(g.attributes[attr].array[k*len+j]);o.push(x);}return o;};
  expect(unchanged(a)).toEqual(unchanged(b));
  expect(rows).toHaveLength(7);
  for(const edge of edges){
   const ix=[] as number[];for(let i=0;i<p.count;i+=3)if(matchEdge(p,i)===edge)ix.push(i,i+1,i+2);
   expect(ix).toHaveLength(12);
   const q=selected.p[edge],r=selected.p[(edge+1)%selected.p.length],length=Math.hypot(r[0]-q[0],r[1]-q[1]);
   const span=wallWindowProjection(selected,rows,length,character,true,true)!;
   expect(span.max).toBe(7);
   const oldIx=[] as number[];for(let i=0;i<old.count;i+=3)if(matchEdge(old,i)===edge)oldIx.push(i,i+1,i+2);
   expect(oldIx).toHaveLength(6);
   const oldBottom=windowVertex(span,0,0),oldTop=windowVertex(span,0,22.4);
   const band=kaimiBlueBand(true,edge)!;
   const low=new T.Color(band.lower).multiplyScalar(.95),high=new T.Color(band.upper).multiplyScalar(.95);
   for(let j=0;j<ix.length;j++){
    const i=ix[j],y=p.getY(i),w=a.attributes.cityWindow,cl=a.attributes.cityFacadeClass,c=a.attributes.color;
    const bottomStrip=j<6;expect(cl.getX(i)).toBe(SOURCE_REVIEWED_PAINT);
    const col=bottomStrip?low:high;
    if(indexed){expect(c.getX(i)).toBeCloseTo(col.r,4);expect(c.getY(i)).toBeCloseTo(col.g,4);expect(c.getZ(i)).toBeCloseTo(col.b,4);}
    else {expect(c.getX(i)).toBeCloseTo(col.r,6);expect(c.getY(i)).toBeCloseTo(col.g,6);expect(c.getZ(i)).toBeCloseTo(col.b,6);}
    expect(y>=-1e-5&&y<=22.40001).toBe(true);
    if(bottomStrip)expect(y<=9.60001).toBe(true);else expect(y>=9.59999).toBe(true);
    const horizontal=Math.hypot(p.getX(i)-q[0],p.getZ(i)-q[1])<.001?0:1;
    const packed=windowVertex(span,horizontal,y);expect(Math.abs(w.array[i*4]-packed[0])).toBeLessThanOrEqual(1);
    expect(Math.abs(w.array[i*4+1]-packed[1])).toBeLessThanOrEqual(1);
    expect(w.array[i*4+2]).toBe(Math.min(127,span.max)*512+finish);
    expect(w.array[i*4+3]).toBe(span.size);
    const interp=oldBottom[1]+(oldTop[1]-oldBottom[1])*y/22.4;
    expect(Math.abs(w.array[i*4+1]-interp)).toBeLessThanOrEqual(1);
   }
  }
 }finally{before.dispose();after.dispose();a.dispose();b.dispose();}
});

it('ignores paint on an edge covered by another shell, even at the seam',()=>{
 const wallMap=new WeakMap<number[],any>();
 wallMap.set(selected.p[6],{...selected,id:'adjacent',p:selected.p,h:16});
 const a=assemble(selected,true,true,wallMap),b=assemble(held,true,true,wallMap);
 try{
  expect(getTris(a)-getTris(b)).toBe(4); // only the two other edges
  const colour=expanded(a);const p=colour.attributes.position as T.BufferAttribute;
  for(let i=0;i<p.count;i+=3)if(matchEdge(p,i)===6)
   expect(colour.attributes.cityFacadeClass.getX(i)%16).not.toBe(SOURCE_REVIEWED_PAINT);
  colour.dispose();
  const lowA=assemble(selected,true,false,wallMap,false),lowB=assemble(held,true,false,wallMap,false);
  try{expect(getTris(lowA)-getTris(lowB)).toBe(4);}finally{lowA.dispose();lowB.dispose();}
 }finally{a.dispose();b.dispose();}
});

it('same actual district material and number of meshes in both render modes, with unchanged close window geometry',()=>{
 for(const photo of [true,false])for(const career of [true,false]){
  const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
  const old=new MappedBuildingCells([held],wall,glass,false,false,photo,career,career);
  const fresh=new MappedBuildingCells([selected],wall,glass,false,false,photo,career,career);
  type Layer={districts:{root?:T.Group}[];buildDistrict(d:unknown):Iterable<void>};
  const build=(cells:MappedBuildingCells)=>{const x=cells as unknown as Layer;for(const d of x.districts)for(const _ of x.buildDistrict(d)){};return x.districts.flatMap(d=>d.root?.children.filter(c=>c instanceof T.Mesh) as T.Mesh[]??[]);};
  const a=build(old),b=build(fresh);
  try{
   expect(a.length).toBe(b.length);expect(a.length).toBeGreaterThan(0);
   expect(a.every(m=>m.material===wall)&&b.every(m=>m.material===wall)).toBe(true);
   expect(b.reduce((n,m)=>n+getTris(m.geometry),0)-a.reduce((n,m)=>n+getTris(m.geometry),0)).toBe(6);
   const nearA=old.build([held],true,true),nearB=fresh.build([selected],true,true);
   try{expect(nearA.children.length).toBe(nearB.children.length);for(let i=0;i<nearA.children.length;i++){
    const x=nearA.children[i] as T.Mesh,y=nearB.children[i] as T.Mesh;expect((x.material as T.Material).type).toBe((y.material as T.Material).type);
    for(const k of Object.keys(x.geometry.attributes))expect(Array.from(x.geometry.attributes[k].array)).toEqual(Array.from(y.geometry.attributes[k].array));
   }}finally{for(const r of [nearA,nearB])r.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});}
  }finally{old.dispose();fresh.dispose();wall.dispose();glass.dispose();}
 }
});
