import {expect,it} from 'vitest';
import * as T from 'three';
import {makeTemplate,compactBalconyTemplate,BalconyLife,balconyVariant} from './balconyLife';
const fields=['positions','normals','colors','flutter'] as const;
it('preserves every original triangle attribute bit-for-bit including cloth weights for all variants',()=>{
 let baseline=0,after=0;
 for(let variant=0;variant<16;variant++){
  const a=makeTemplate(variant),b=compactBalconyTemplate(a);
  for(const key of fields){
   const stride=key==='flutter'?1:3;
   const expected=new Uint32Array(a[key].buffer),actual=new Uint32Array(b[key].buffer);
   const expanded=new Uint32Array(expected.length);
   for(let j=0;j<b.indices.length;j++)expanded.set(actual.subarray(b.indices[j]*stride,(b.indices[j]+1)*stride),j*stride);
   expect(expanded).toEqual(expected);
  }
  expect(b.indices.length).toBe(a.flutter.length);
  expect(b.flutter.length).toBeLessThan(a.flutter.length);
  baseline=Math.max(baseline,a.flutter.length*56*40);
  after=Math.max(after,b.flutter.length*56*40+b.indices.length*56*2);
 }
 expect(baseline).toBe(1800960);expect(after).toBeLessThan(baseline*.85);
});
it('keeps original draw range, active capacity and lifecycle on synthetic anonymous balconies',()=>{
 const group=new T.Group(),life=new BalconyLife(group);
 const bays=Array.from({length:100},(_,i)=>({x:(i%10-5)*2,y:2,z:-Math.floor(i/10)*2,yaw:0})).filter(b=>balconyVariant(b as any)<16).slice(0,56);
 for(const b of bays)life.include(b as any,{x:0,z:10},false);
 life.flush(0,false);
 const mesh=group.children[0] as T.Mesh;
 const count=bays.reduce((n,b)=>n+makeTemplate(balconyVariant(b as any)).flutter.length,0);
 expect(mesh.geometry.drawRange.count).toBe(count);
 expect(mesh.userData.balconies).toBe(bays.length);
 expect(mesh.geometry.index).not.toBeNull();
 const indices=mesh.geometry.index!.array.slice(0,count);
 expect(Math.max(...indices)).toBeLessThan(mesh.geometry.attributes.position.count);
 life.flush(1,false);
 expect(mesh.visible).toBe(false);
 life.dispose();expect(group.children).toHaveLength(0);
});
