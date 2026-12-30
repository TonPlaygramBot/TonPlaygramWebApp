// @vitest-environment node
import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three'
import {it,expect} from 'vitest'
import {unwrapScalpCap} from './scalpCap'
function hemisphere(fold=false){
 const C=144,R=50,p:number[]=[],uv:number[]=[],indices:number[]=[]
 for(let j=0;j<=R;j++)for(let i=0;i<=C;i++){
  const a=2*Math.PI*(i%C)/C,t=(1-j/R)*Math.PI*.48
  // Rear hemisphere, pole at final ring, indexed duplicates at the UV meridian.
  p.push(Math.cos(a)*75*Math.sin(t),Math.sin(a)*80*Math.sin(t),-105*Math.cos(t))
  uv.push(i/C,1-j/R)
  if(i<C&&j<R){const k=j*(C+1)+i,m=k+C+1;indices.push(k,k+1,m,k+1,m+1,m)}
 }
 if(fold){const k=3*(44*(C+1)+40);p[k]*=-1;p[k+1]*=-1}
 const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(p,3));g.setAttribute('uv',new Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals()
 return {g,C,R}
}
const source=new Uint8ClampedArray(1024*512*4).fill(0)
for(let y=0;y<512;y++)for(let x=0;x<1024;x++){const k=4*(y*1024+x);source.set([80+x%113,40+y%101,30,255],k)}
it('creates a separate planar island with identical seam vertices, normals, and finite UVs',()=>{
 const {g,C,R}=hemisphere(),p=g.getAttribute('position').array.slice(),norm=g.getAttribute('normal').array.slice(),count=p.length/3
 const result=unwrapScalpCap(g,C,R,source,1024,512)!
 expect(result).toBeDefined();expect(result.length).toBe(1024*1024*4)
 expect(Buffer.compare(Buffer.from(result.subarray(0,source.length)),Buffer.from(source))).toBe(0)
 const next=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv')
 expect(next.count).toBe(count+C+1)
 expect(next.array.slice(0,p.length)).toEqual(p)
 expect(n.array.slice(0,norm.length)).toEqual(norm)
 const a=new Vector3(),b=new Vector3()
 for(let i=0;i<=C;i++){
  const src=38*(C+1)+i,dst=count+i
  expect(a.fromBufferAttribute(next,src).distanceTo(b.fromBufferAttribute(next,dst))).toBe(0)
  expect(a.fromBufferAttribute(n,src).distanceTo(b.fromBufferAttribute(n,dst))).toBe(0)
  expect(uv.getY(src)).toBeGreaterThan(.5);expect(uv.getY(dst)).toBeLessThan(.5)
 }
 expect(Array.from(uv.array).every(v=>Number.isFinite(v)&&v>=0&&v<=1)).toBe(true)
 g.dispose()
},15000)
it('rejects folding without mutating geometry or UVs',()=>{
 const {g,C,R}=hemisphere(true),before=g.getAttribute('uv').array.slice(),count=g.getAttribute('position').count
 expect(unwrapScalpCap(g,C,R,source,1024,512)).toBeUndefined()
 expect(g.getAttribute('uv').array).toEqual(before);expect(g.getAttribute('position').count).toBe(count);g.dispose()
})
