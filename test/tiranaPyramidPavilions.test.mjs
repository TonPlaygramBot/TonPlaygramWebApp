import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildNativeModel} from '../webapp/src/games/tirana-landmarks/nativeModels.mjs';

const sites=[
 {x:-22,z:30,yaw:.08,w:6.8,h:4.8,d:6.2,material:'coral'},
 {x:22,z:30,yaw:-.08,w:6.8,h:4.6,d:6.2,material:'blue'},
 {x:-30,z:-18,yaw:-.12,w:6.4,h:4.2,d:5.7,material:'gold'},
];
function localPositions(model,material,site){
 const {x,z,yaw,w,h,d}=site,c=Math.cos(yaw),s=Math.sin(yaw);
 const p=model.meshes.find(m=>m.material===material).positions,inside=[];
 for(let i=0;i<p.length;i+=3){
  const gx=p[i]-x,gz=p[i+2]-z;
  const a=c*gx-s*gz,b=p[i+1]-.11,q=s*gx+c*gz;
  if(Math.abs(a)<=w/2+1e-6&&b>=-1e-6&&b<=h+1e-6&&Math.abs(q)<=d/2+1e-6)inside.push([a,b,q]);
 }
 return inside;
}
test('Piramida park volumes retain the same three mounted visual envelopes in both LODs',()=>{
 for(const lod of ['near','far'])for(const site of sites){
  const model=buildNativeModel('pyramid',lod);
  const p=localPositions(model,site.material,site);
  for(const [i,min,max] of [[0,-site.w/2,site.w/2],[1,0,site.h],[2,-site.d/2,site.d/2]]){
   assert.ok(Math.abs(Math.min(...p.map(a=>a[i]))-min)<1e-6);
   assert.ok(Math.abs(Math.max(...p.map(a=>a[i]))-max)<1e-6);
  }
 }
});
test('all three glass fronts are inset and retain the same aperture across LODs',()=>{
 const [near,far]=['near','far'].map(lod=>buildNativeModel('pyramid',lod));
 const areas=[];
 for(const site of sites){
  const pane=model=>localPositions(model,'glass',site).filter(p=>Math.abs(p[2]-(site.d/2-.12))<1e-6);
  const glass=pane(near);
  assert.deepEqual(glass,pane(far));
  assert.equal(glass.length,6);
  const area=(Math.max(...glass.map(p=>p[0]))-Math.min(...glass.map(p=>p[0])))*(Math.max(...glass.map(p=>p[1]))-Math.min(...glass.map(p=>p[1])));
  areas.push(area);
 }
 assert.equal(new Set(areas.map(x=>x.toFixed(2))).size,3);
});
test('both Piramida LODs retain the five shared material batches and existing triangle ceilings',()=>{
 for(const [lod,max] of [['near',4400],['far',1250]]){
  const model=buildNativeModel('pyramid',lod);
  assert.equal(model.meshes.length,5);
  assert.ok(model.triangles<max);
  assert.ok(model.meshes.every(m=>m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite)));
 }
});
test('the front flight climbs continuously above the shell, with outward facing treads at both distances',()=>{
 for(const [lod,count] of [['near',86],['far',18]]){
  const {positions:p,normals:n}=buildNativeModel('pyramid',lod).meshes.find(m=>m.material==='pale');
  const levels=new Map();
  for(let i=0;i<p.length;i+=3){
   if(Math.abs(Math.abs(p[i])-2.85)>1e-6||n[i+1]<.999||p[i+2]<7)continue;
   const y=p[i+1],z=p[i+2];
   assert.ok(y>.18+(29-z)*18/22,'shell must not clip through the flat treads');
   if(!levels.has(y))levels.set(y,new Set());
   levels.get(y).add(z);
  }
  assert.equal(levels.size,count);
  let front=29;
  for(const [,depths] of [...levels].sort(([a],[b])=>a-b)){
   assert.equal(depths.size,2);
   assert.equal(Math.max(...depths),front);
   front=Math.min(...depths);
  }
  assert.equal(front,7);
 }
});
