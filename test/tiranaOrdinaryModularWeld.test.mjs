import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import * as T from '../webapp/public/vendor/three/build/three.module.js';
const legacy="function appendModularWall(\n a:number[],c:number[],base:number,low:number,high:number,reverse:boolean,bands:readonly ShellBand[],\n facade:number,windowCorners:number[][],edgeColor:T.Color,positions:number[],colors:number[],facades:number[],windows:number[],batch:ShellBatch\n){\n const dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);\n const inv=(reverse?1:-1)/length,nx=dz*inv,nz=-dx*inv;\n const xCuts=[0,MODULAR_MARGIN,MODULAR_MARGIN+MODULAR_BEVEL,length-MODULAR_MARGIN-MODULAR_BEVEL,length-MODULAR_MARGIN,length];\n const yCuts=[low,...bands.flatMap(({lo,hi})=>[base+lo,base+lo+MODULAR_BEVEL,base+hi-MODULAR_BEVEL,base+hi]),high];\n const u0=(-nz*a[0]+nx*a[1])/4,u1=(-nz*c[0]+nx*c[1])/4;\n const rgb=[channel(edgeColor.r*.95),channel(edgeColor.g*.95),channel(edgeColor.b*.95)];\n const point=(x:number,y:number)=>{\n  const u=x/length,v=(y-low)/(high-low);\n  const innerX=x>=MODULAR_MARGIN+MODULAR_BEVEL&&x<=length-MODULAR_MARGIN-MODULAR_BEVEL;\n  const innerY=bands.some(({lo,hi})=>y>=base+lo+MODULAR_BEVEL&&y<=base+hi-MODULAR_BEVEL);\n  const depth=innerX&&innerY?MODULAR_RECESS:0;\n  return {p:[a[0]+dx*u-nx*depth,y,a[1]+dz*u-nz*depth],uv:[u0+(u1-u0)*u,y/4],\n   window:windowCorners[0].map((_,k)=>Math.round(\n     (windowCorners[0][k]*(1-u)+windowCorners[1][k]*u)*(1-v)+(windowCorners[3][k]*(1-u)+windowCorners[2][k]*u)*v))};\n };\n for(let i=0;i<xCuts.length-1;i++)for(let j=0;j<yCuts.length-1;j++){\n  const q=[point(xCuts[i],yCuts[j]),point(xCuts[i+1],yCuts[j]),point(xCuts[i+1],yCuts[j+1]),point(xCuts[i],yCuts[j+1])];\n  for(const ids of reverse?[[0,2,1],[0,3,2]]:[[0,1,2],[0,2,3]]){\n   const [p,s,t]=ids.map(k=>q[k].p),u=[s[0]-p[0],s[1]-p[1],s[2]-p[2]],v=[t[0]-p[0],t[1]-p[1],t[2]-p[2]];\n   const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0],m=1/Math.hypot(x,y,z);\n   for(const k of ids){const o=q[k];batch.indices.push(positions.length/3);positions.push(...o.p);batch.normals.push(short(x*m),short(y*m),short(z*m));\n    batch.uv.push(...o.uv);colors.push(...rgb);facades.push(facade);windows.push(...o.window);}\n  }\n }\n}\n";
const source=readFileSync(new URL('../webapp/src/games/tirana-neighbourhood/buildingShell.ts',import.meta.url),'utf8'),active=source.slice(source.indexOf('function appendModularWall('),source.indexOf('/** Direct footprint',source.indexOf('function appendModularWall('))).trim();
const compile=function compile(src){let s=src.replaceAll(' as number[]','').replace('typeof grid[number][number]','ReturnType<typeof point>').replace(/:readonly ShellBand\[\]|:number\[\]\[\]|:number\[\]|:number|:boolean|:T.Color|:ShellBatch|:ReturnType<typeof point>|:typeof a/g,"").replace("new Map<string,number>()","new Map()");return new Function("short","channel","MODULAR_RECESS","MODULAR_MARGIN","MODULAR_BEVEL",s+"\nreturn appendModularWall")(v=>Math.round(32767*v),v=>Math.round(65535*v),.12,.28,.10)};
const run=function run(f,a,c,base,low,high,reverse,bands){const positions=[],colors=[],facades=[],windows=[],batch={indices:[],normals:[],uv:[]};f(a,c,base,low,high,reverse,bands,119,[[0,0,4000,32768],[40000,0,4000,32768],[40000,65535,4000,32768],[0,65535,4000,32768]],{r:.7,g:.6,b:.5},positions,colors,facades,windows,batch); return {positions,colors,facades,windows,batch}};
// A packed Int16 normal has no signed-zero distinction. Compare the actual GPU
// representation, but assert raw inputs are finite so packing cannot mask NaN.
const old=compile(legacy),next=compile(active),expand=(o,attr,size)=>o.batch.indices.flatMap(i=>attr.slice(i*size,i*size+size));
test('ordinary modular shell weld preserves every legacy triangle and attribute',()=>{let seed=6;const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);for(let k=0;k<120;k++){const len=5+rand()*20,angle=rand()*Math.PI*2,a=[-2000+rand()*4000,-2000+rand()*4000],c=[a[0]+len*Math.cos(angle),a[1]+len*Math.sin(angle)],base=rand()*110,high=base+9,reverse=k%2===0,bands=k%3===0?[{lo:3.1,hi:4},{lo:6,hi:7}]:[{lo:3.1,hi:5}];const x=run(old,a,c,base,base,high,reverse,bands),y=run(next,a,c,base,base,high,reverse,bands);assert.equal(x.batch.indices.length,y.batch.indices.length);assert.ok(y.positions.length<x.positions.length*.5);assert.ok(x.batch.normals.every(Number.isFinite)&&y.batch.normals.every(Number.isFinite));for(const [u,v,size] of [[x.positions,y.positions,3],[x.colors,y.colors,3],[x.facades,y.facades,1],[x.windows,y.windows,4],[Array.from(new Int16Array(x.batch.normals)),Array.from(new Int16Array(y.batch.normals)),3],[x.batch.uv,y.batch.uv,2]])assert.deepEqual(expand(x,u,size),expand(y,v,size));}});

const host=readFileSync(new URL('../webapp/src/games/tirana-neighbourhood/MappedBuildingCells.ts',import.meta.url),'utf8');
const geomSource=source.slice(source.indexOf('export function shellGeometry(')).replace('export function','function').replace(/:number\[\]|\?:ShellBatch|\?:number\[\]/g,'');
const shellGeometry=new Function('T',geomSource+'\nreturn shellGeometry')(T);
const bytes=o=>Object.values(o.attributes).reduce((n,a)=>n+a.array.byteLength,0)+o.index.array.byteLength;
test('actual indexed shell buffer preserves attribute types/counts and expanded data',()=>{
 for(const bands of [[{lo:3.1,hi:5}],[{lo:3.1,hi:4},{lo:6,hi:7}]]){
  const x=run(old,[3,1],[18,11],0,0,9,false,bands),y=run(next,[3,1],[18,11],0,0,9,false,bands);
  const a=shellGeometry(x.positions,x.colors,x.facades,x.windows,x.batch),b=shellGeometry(y.positions,y.colors,y.facades,y.windows,y.batch);
  assert.equal(a.index.array.constructor,Uint16Array);assert.equal(b.index.array.constructor,Uint16Array);assert.equal(a.index.count,b.index.count);
  assert.equal(a.index.count/3,bands.length===1?50:90);assert.equal(a.attributes.position.count,bands.length===1?150:270);assert.equal(b.attributes.position.count,bands.length===1?62:112);
  assert.equal(bytes(a),bands.length===1?6450:11610);assert.equal(bytes(b),bands.length===1?2842:5132);
  assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes));
  for(const k of Object.keys(a.attributes)){const x=a.attributes[k],y=b.attributes[k];assert.equal(x.array.constructor,y.array.constructor);assert.equal(x.itemSize,y.itemSize);assert.equal(x.normalized,y.normalized);assert.equal(x.count,a.attributes.position.count);assert.equal(y.count,b.attributes.position.count);assert.equal(x.array.length,x.itemSize*x.count);assert.equal(y.array.length,y.itemSize*y.count);assert.deepEqual(Array.from(a.index.array).flatMap(i=>Array.from(x.array.slice(i*x.itemSize,(i+1)*x.itemSize))),Array.from(b.index.array).flatMap(i=>Array.from(y.array.slice(i*y.itemSize,(i+1)*y.itemSize))));}
  assert.ok(Array.from(b.index.array).every(i=>i<b.attributes.position.count));a.dispose();b.dispose();
 }
});
test('no budget, ownership, LOD or fallback policy change in weld-only candidate',()=>{
 assert.match(source,/panelBudget\?\.remaining===1&&batch&&facades&&windows&&reviewedStreetPanels&&newPlaster/);
 assert.match(source,/if\(modular&&panelBudget\)panelBudget.remaining=0/);
 assert.match(host,/MODULAR_DISTRICT_LIMIT=8/);assert.match(host,/MODULAR_FALLBACK_CELL_BYTES=256\*1024, MODULAR_FALLBACK_TOTAL_BYTES=1024\*1024/);
 assert.match(host,/\{remaining:1\}:undefined/);assert.match(host,/footprints\[i\].distance<=330\?panelBudget:undefined/);
 assert.match(host,/panelBefore===1&&panelBudget\?\.remaining===0/);assert.match(host,/panelBudget.remaining=-1/);assert.match(host,/fallback.mesh.geometry=fallback.geometry;detailed.dispose\(\)/);assert.match(host,/this.modularShellHigh&&!enabled/);
});

test('mixed wall batch keeps prior vertices, winding, bounding sphere and packed attributes across index-width transition',()=>{
 const start=()=>({positions:[0,0,0,1,0,0,0,0,1],colors:Array(9).fill(40000),facades:[0,0,0],windows:Array(12).fill(0),batch:{indices:[0,1,2],normals:[0,32767,0,0,32767,0,0,32767,0],uv:[0,0,1,0,0,1]}});
 const x=start(),y=start();
 for(let k=0;k<500;k++){
  const angle=k*.319,len=5+(k%20)*.9,b=[k%25*30,Math.floor(k/25)*30],c=[b[0]+len*Math.cos(angle),b[1]+len*Math.sin(angle)];
  const base=k%9*.4,bands=k%2?[{lo:3.1,hi:5}]:[{lo:3.1,hi:4},{lo:6,hi:7}],corners=[[0,0,4000,32768],[40000,0,4000,32768],[40000,65535,4000,32768],[0,65535,4000,32768]],color={r:.7,g:.6,b:.5};
  for(const [f,out] of [[old,x],[next,y]])f(b,c,base,base,base+9,k%2===1,bands,119,corners,color,out.positions,out.colors,out.facades,out.windows,out.batch);
 }
 const a=shellGeometry(x.positions,x.colors,x.facades,x.windows,x.batch),b=shellGeometry(y.positions,y.colors,y.facades,y.windows,y.batch);
 try{
  assert.equal(a.index.array.constructor,Uint32Array);assert.equal(b.index.array.constructor,Uint16Array);
  assert.equal(a.index.count,b.index.count);assert.deepEqual(Array.from(a.index.array.slice(0,3)),Array.from(b.index.array.slice(0,3)));
  assert.deepEqual(a.boundingSphere.center.toArray(),b.boundingSphere.center.toArray());assert.equal(a.boundingSphere.radius,b.boundingSphere.radius);
  for(const key of Object.keys(a.attributes)){
   const u=a.attributes[key],v=b.attributes[key];assert.equal(u.array.constructor,v.array.constructor);assert.equal(u.itemSize,v.itemSize);assert.equal(u.normalized,v.normalized);
   for(let i=0;i<a.index.count;i++)for(let j=0;j<u.itemSize;j++)assert.equal(u.array[a.index.array[i]*u.itemSize+j],v.array[b.index.array[i]*v.itemSize+j]);
  }
  assert.ok(bytes(b)<bytes(a)*.5);
 }finally{a.dispose();b.dispose();}
});
