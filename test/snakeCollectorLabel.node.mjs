import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {paintSnakeBadge} from '../webapp/src/utils/snakeBoardGuide.ts';
const source=fs.readFileSync(new URL('../webapp/src/components/SnakeBoard3D.jsx',import.meta.url),'utf8');
const start=source.indexOf('function drawCollectorTileLabel('),end=source.indexOf('function createCollectorTileLabel(',start);
assert.ok(start>=0&&end>start);
function record(number,kind){
 const calls=[];
 const gradient={addColorStop(){}};
 const ctx=new Proxy({
   font:'',fillStyle:'',strokeStyle:'',lineWidth:0,
   createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
   fillText:(text,x,y)=>calls.push({type:'fill',text,x,y,font:ctx.font}),
   strokeText:(text,x,y)=>calls.push({type:'stroke',text,x,y,font:ctx.font})
 },{get:(obj,key)=>obj[key]??(()=>{})});
 const badge=(ctx,size,kind,compact)=>{calls.push({type:'badge',size,kind,compact});paintSnakeBadge(ctx,size,kind,compact);};
 const draw=Function('paintSnakeBadge',source.slice(start,end)+'\nreturn drawCollectorTileLabel;')(badge);
 draw({width:256,height:256,getContext:()=>ctx},number,kind);
 return calls;
}
test('collector badge-only layout preserves every original large numeral centre and routes the compact variant',()=>{
 for(let n=1;n<=50;n++)for(const kind of ['tile','finish','snake','ladder','bonus']){
   const calls=record(n,kind);
   assert.deepEqual(calls.map(c=>c.type),['stroke','fill','badge']);
   for(const c of calls.slice(0,2)){
     assert.equal(c.text,String(n));assert.equal(c.x,128);assert.equal(c.y,128);
     assert.equal(c.font,`800 ${256*.54}px 'Inter', 'Segoe UI', sans-serif`);
   }
   assert.deepEqual(calls[2],{type:'badge',size:256,kind,compact:true});
 }
});
test('collector label refresh repaints the existing map and restores an ordinary number after a guide changes',()=>{
 const a=source.indexOf('function updateCollectorSnakeBoardLabels('),b=source.indexOf('function createCollectorTileMaterialSet(',a);
 const calls=[],draw=(_image,number,kind)=>calls.push([number,kind]);
 const update=Function('drawCollectorTileLabel',source.slice(a,b)+'\nreturn updateCollectorSnakeBoardLabels;')(draw);
 const texture={image:{},needsUpdate:false};
 const label={userData:{number:47,kind:'tile',texture}};
 const group={children:[label]};
 update(group,new Map([[47,{kind:'ladder'}]]));
 assert.deepEqual(calls,[[47,'ladder']]);assert.equal(texture.needsUpdate,true);
 texture.needsUpdate=false;update(group,new Map([[47,{kind:'ladder'}]]));assert.equal(texture.needsUpdate,false);
 update(group,new Map());assert.deepEqual(calls,[[47,'ladder'],[47,'tile']]);assert.equal(texture.needsUpdate,true);
});

test('legacy badge retains its exact circular envelope while the collector corner fits the texture and keeps a large arrow',()=>{
 const trace=(compact)=>{const arcs=[],moves=[]; const ctx=new Proxy({arc:(x,y,r)=>arcs.push([x,y,r]),moveTo:(x,y)=>moves.push([x,y]),lineTo:(x,y)=>moves.push([x,y])},{get:(o,k)=>o[k]??(()=>{})});paintSnakeBadge(ctx,256,'snake',compact);return {arcs,moves};};
 const old=trace(false),next=trace(true);
 assert.deepEqual(old.arcs[0],[256*.81,256*.19,256*.18]);
 assert.deepEqual(next.arcs[0],[256*.869,256*.131,256*.12]);
 const span=a=>Math.max(...a.moves.map(p=>p[0]))-Math.min(...a.moves.map(p=>p[0]));
 assert.ok(span(next)/span(old)>.88);
 for(const p of next.moves){assert.ok(p[0]>=0&&p[0]<=256&&p[1]>=0&&p[1]<=256);}
});

