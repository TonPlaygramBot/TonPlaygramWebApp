import assert from 'node:assert/strict';
import test from 'node:test';
import {irisVisorLensIndices} from '../webapp/src/games/tiranastreets-november/street-career/city/irisVisorLensIndices.mjs';
const steps=84,rings=8,cy=1.743;
function oldIndices(){
 const idx=[];
 for(let i=0;i<rings;i++)for(let k=0;k<steps;k++){
  const j=(k+1)%steps,b=i*steps+k,c=i*steps+j,d=b+steps,e=c+steps;
  idx.push(b,c,d,c,e,d);
 }
 return idx;
}
// Synthetic non-person ellipse, same lens ring formula and Float32 storage.
function positions(){
 const out=[];
 for(let i=0;i<=rings;i++)for(let k=0;k<steps;k++){
  const r=i/rings,angle=k/steps*2*Math.PI;
  const ex=.072*Math.cos(angle),ey=cy+.032*Math.sin(angle);
  const x=r*ex,y=cy+(ey-cy)*r,z=.151-10*x*x+.0015*(1-r*r);
  out.push(x,y,z);
 }
 return Float32Array.from(out);
}
const cross=(p,a,b,c)=>{
 const u=[p[c*3]-p[b*3],p[c*3+1]-p[b*3+1],p[c*3+2]-p[b*3+2]];
 const v=[p[a*3]-p[b*3],p[a*3+1]-p[b*3+1],p[a*3+2]-p[b*3+2]];
 return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
};
// Replicate indexed normal accumulation with Float32 storage, then normalize.
function normals(p,idx){
 const n=new Float32Array(p.length);
 for(let k=0;k<idx.length;k+=3){
  const face=cross(p,...idx.slice(k,k+3));
  for(const v of idx.slice(k,k+3))for(let j=0;j<3;j++)n[3*v+j]+=face[j];
 }
 for(let i=0;i<n.length;i+=3){
  const length=Math.hypot(n[i],n[i+1],n[i+2]);
  if(length)for(let j=0;j<3;j++)n[i+j]/=length;
 }
 return n;
}
test('removes exactly the 84 zero-area centre faces and keeps every nondegenerate face/winding',()=>{
 const p=positions(),old=oldIndices(),actual=irisVisorLensIndices(steps,rings),expected=[];
 let dropped=0;
 for(let k=0;k<old.length;k+=3){
  const tri=old.slice(k,k+3),n=cross(p,...tri);
  if(Math.hypot(...n)===0)dropped++;else expected.push(...tri);
 }
 assert.equal(dropped,steps);assert.equal(old.length/3,1344);
 assert.equal(actual.length/3,1260);assert.deepEqual(actual,expected);
});
test('retains per-wedge centre normals exactly and creates no zero normals in the fixture',()=>{
 const p=positions(),before=normals(p,oldIndices()),after=normals(p,irisVisorLensIndices(steps,rings));
 assert.deepEqual(after,before);
 for(let v=0;v<p.length/3;v++){
  const n=Array.from(after.subarray(3*v,3*v+3));
  assert.ok(n.every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...n)-1)<1e-6);
 }
});

test('an untouched vertex stays zero-normal; removing zero-area faces adds no new normal signal',()=>{
 const base=positions(),p=new Float32Array(base.length+3);p.set(base);
 const old=normals(p,oldIndices()),updated=normals(p,irisVisorLensIndices(steps,rings));
 assert.deepEqual(updated,old);
 assert.deepEqual(Array.from(updated.slice(-3)),[0,0,0]);
});
