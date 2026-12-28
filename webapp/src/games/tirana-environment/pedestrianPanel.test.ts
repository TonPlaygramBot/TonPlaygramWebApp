import {expect,it} from 'vitest';
import {pedestrianPanel} from './InfrastructureLayer';
import {Vector3} from 'three';

const fingerprint=(array:ArrayLike<number>)=>{
 let h=2166136261;
 const bytes=new Uint8Array(Float32Array.from(array).buffer);
 for(const byte of bytes)h=Math.imul(h^byte,16777619);
 return (h>>>0).toString(16).padStart(8,'0');
};
it('retains the generic pedestrian asset far LOD byte-for-byte',()=>{
 const g=pedestrianPanel(false);
 try{
  expect(g.getAttribute('position').count/3).toBe(60);
  expect(fingerprint(g.getAttribute('position').array)).toBe('9d3d0709');
  expect(fingerprint(g.getAttribute('color').array)).toBe('37e2a715');
  // Three.js retains signed zero on 36 axes in this build. The untouched
  // pre-chamfer panel has the same bytes. Also check the unsigned signature.
  const normals=g.getAttribute('normal').array;
  expect(fingerprint(normals)).toBe('66aeea25');
  expect(fingerprint(Array.from(normals,n=>n===0?0:n))).toBe('3f697a25');
 }finally{g.dispose();}
});
it('closes near decorative collars and chamfers only the exposed handrail within its original envelope',()=>{
 const g=pedestrianPanel(true);
 const p=g.getAttribute('position'),n=g.getAttribute('normal'),c=g.getAttribute('color');
 const a=new Vector3(),b=new Vector3(),d=new Vector3(),face=new Vector3(),normal=new Vector3();
 try{
  g.computeBoundingBox();
  expect(g.boundingBox!.min.toArray()).toEqual([-.5,0,-Math.fround(.048)]);
  expect(g.boundingBox!.max.toArray()).toEqual([ .5,1, Math.fround(.048)]);
  expect(p.count/3).toBe(172);
  expect(c.count).toBe(p.count);expect(n.count).toBe(p.count);
  let bevel=0,collarCaps=0;
  for(let i=0;i<p.count;i+=3){
   a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);d.fromBufferAttribute(p,i+2).sub(a);
   face.crossVectors(b,d);
   expect(face.length()).toBeGreaterThan(1e-8);
   face.normalize();
   for(let j=i;j<i+3;j++){
    normal.fromBufferAttribute(n,j);
    expect(normal.length()).toBeCloseTo(1,5);
    expect(normal.dot(face)).toBeGreaterThan(.99999);
   }
   if(Math.abs(face.x)<.001&&Math.abs(Math.abs(face.y)-Math.SQRT1_2)<.001&&Math.abs(Math.abs(face.z)-Math.SQRT1_2)<.001)bevel++;
   if(Math.abs(face.y)>.999&&[.0755,.1665,.897,.923].some(y=>Math.abs(a.y-y)<1e-6))collarCaps++;
  }
  expect(bevel).toBe(8);expect(collarCaps).toBe(16);
 }finally{g.dispose();}
});
